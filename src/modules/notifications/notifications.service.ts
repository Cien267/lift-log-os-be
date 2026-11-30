import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { NotificationType, MuscleGroup } from '../../common/enums/forge.enums';
import { Notification } from './entities/notification.entity';
import { PersonalRecord } from '../records/entities/personal-record.entity';
import { UserSettings } from '../settings/entities/user-settings.entity';
import { Exercise } from '../exercises/entities/exercise.entity';
import { Workout } from '../workouts/entities/workout.entity';
import { WorkoutExercise } from '../workouts/entities/workout-exercise.entity';
import { WorkoutSet } from '../workouts/entities/workout-set.entity';
import { isCardioExercise } from '../workouts/workout-rules';
import { BUCKET, BUCKET_LABEL, Bucket, WHATS_NEW } from './notifications.constants';

type Lang = 'en' | 'vi';

export interface WeeklySummaryPayload {
  weekStart: string;
  weekEnd: string;
  sessions: number;
  weeklyGoal?: number;
  totalVolume: number;
  totalDurationSec: number;
  muscles: { bucket: Bucket; label: string; value: number; pct: number }[];
  neglected: string[];
  prCount: number;
  goalMet?: boolean;
  coachComment: string;
  improvements: string[];
  wins: string[];
}

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly repo: Repository<Notification>,
    private readonly dataSource: DataSource,
  ) {}

  // ---------- REST ----------
  async list(userId: string): Promise<Notification[]> {
    await this.ensureNotifications(userId);
    return this.repo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  async unreadCount(userId: string): Promise<{ count: number }> {
    await this.ensureNotifications(userId);
    const count = await this.repo.count({ where: { userId, isRead: false } });
    return { count };
  }

  async markRead(userId: string, id: string): Promise<Notification> {
    const n = await this.repo.findOneBy({ id, userId });
    if (!n) throw new NotFoundException('Không tìm thấy thông báo');
    await this.repo.update({ id }, { isRead: true, updatedAt: new Date() });
    return this.repo.findOneByOrFail({ id });
  }

  async markAllRead(userId: string): Promise<{ updated: number }> {
    const res = await this.repo.update(
      { userId, isRead: false },
      { isRead: true, updatedAt: new Date() },
    );
    return { updated: res.affected ?? 0 };
  }

  async remove(userId: string, id: string): Promise<void> {
    const n = await this.repo.findOneBy({ id, userId });
    if (!n) throw new NotFoundException('Không tìm thấy thông báo');
    await this.repo.softDelete({ id });
  }

  async refresh(userId: string): Promise<{ ok: true }> {
    await this.ensureNotifications(userId);
    return { ok: true };
  }

  // ---------- sinh ----------
  async ensureNotifications(userId: string): Promise<void> {
    const settings = await this.dataSource
      .getRepository(UserSettings)
      .findOneBy({ userId });
    const lang: Lang = settings?.language === 'vi' ? 'vi' : 'en';
    await this.ensureWhatsNew(userId, lang);
    if (settings?.notificationsEnabled ?? false) {
      await this.ensureWeeklySummary(userId, lang, settings?.weeklyGoal ?? null);
    }
  }

  async createNotification(
    userId: string,
    n: {
      type: NotificationType;
      title: string;
      subtitle?: string | null;
      payload?: Record<string, unknown> | null;
      key?: string | null;
      createdAt?: Date;
    },
    manager?: EntityManager,
  ): Promise<Notification | null> {
    const repo = manager ? manager.getRepository(Notification) : this.repo;
    if (n.key) {
      const existing = await repo.findOneBy({ userId, key: n.key });
      if (existing) return null;
    }
    const record = repo.create({
      id: randomUUID(),
      userId,
      type: n.type,
      key: n.key ?? null,
      title: n.title,
      subtitle: n.subtitle ?? null,
      payload: n.payload ?? null,
      isRead: false,
      createdAt: n.createdAt ?? new Date(),
    });
    try {
      return await repo.save(record);
    } catch {
      // uq_notifications_user_key race → đã tồn tại
      return null;
    }
  }

  async ensureWhatsNew(userId: string, lang: Lang): Promise<void> {
    for (const e of WHATS_NEW) {
      await this.createNotification(userId, {
        type: NotificationType.WhatsNew,
        key: `whats_new:${e.version}`,
        title: e.title[lang],
        subtitle: e.subtitle[lang],
        payload: { version: e.version, body: e.body[lang] },
      });
    }
  }

  async ensureWeeklySummary(
    userId: string,
    lang: Lang,
    weeklyGoalSetting: number | null,
  ): Promise<void> {
    const currentWeek = getWeekStart(new Date());
    const lastWeek = new Date(currentWeek);
    lastWeek.setDate(lastWeek.getDate() - 7);
    const key = `weekly_summary:${fmtISO(lastWeek)}`;
    const existing = await this.repo.findOneBy({ userId, key });
    if (existing) return;
    const payload = await this.buildWeeklySummary(
      userId,
      lastWeek,
      lang,
      weeklyGoalSetting ?? 0,
    );
    if (!payload) return; // no activity — skip
    const rangeLabel = `${fmtISO(payload.weekStart)} – ${fmtISO(payload.weekEnd)}`;
    await this.createNotification(userId, {
      type: NotificationType.WeeklySummary,
      key,
      title: lang === 'en' ? 'Last week in review' : 'Xem lại tuần trước',
      subtitle: `${rangeLabel} · ${payload.sessions} ${lang === 'en' ? 'session' : 'buổi'}${payload.sessions > 1 && lang === 'en' ? 's' : ''} · ${Math.round(payload.totalVolume)} kg · ${formatDuration(payload.totalDurationSec)}`,
      payload: payload as unknown as Record<string, unknown>,
    });
  }

  async buildWeeklySummary(
    userId: string,
    weekStart: Date,
    lang: Lang,
    weeklyGoal: number,
  ): Promise<WeeklySummaryPayload | null> {
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const startMs = weekStart.getTime();
    const endMs = new Date(weekStart).setDate(weekStart.getDate() + 7);

    const workouts = await this.dataSource
      .getRepository(Workout)
      .createQueryBuilder('w')
      .where('w.userId = :userId', { userId })
      .andWhere('w.deletedAt IS NULL')
      .andWhere('w.startTime >= :start AND w.startTime < :end', {
        start: new Date(startMs),
        end: new Date(endMs),
      })
      .getMany();
    const done = workouts.filter((w) => w.endTime);
    if (done.length === 0) return null;

    let totalVolume = 0;
    let totalDur = 0;
    const buckets: Partial<Record<Bucket, number>> = {};
    for (const w of done) {
      const agg = await this.computeWorkoutAggregate(userId, w.id);
      totalVolume += agg.totalVolume;
      totalDur += agg.durationSec;
      for (const [mg, vol] of Object.entries(agg.muscleVolume)) {
        const b = BUCKET[mg as MuscleGroup];
        buckets[b] = (buckets[b] ?? 0) + (vol ?? 0);
      }
    }
    const totalBucketVol = Object.values(buckets).reduce((a, b) => a + (b ?? 0), 0);
    const muscles = (Object.entries(buckets) as [Bucket, number][])
      .filter(([, v]) => v > 0)
      .map(([bucket, value]) => ({
        bucket,
        label: BUCKET_LABEL[bucket],
        value: Math.round(value),
        pct: totalBucketVol > 0 ? Math.round((value / totalBucketVol) * 100) : 0,
      }))
      .sort((a, b) => b.value - a.value);

    const trained = new Set(muscles.map((m) => m.bucket));
    const neglected = (['legs', 'back', 'chest', 'shoulders', 'arms', 'core'] as Bucket[])
      .filter((b) => !trained.has(b))
      .map((b) => BUCKET_LABEL[b]);

    const prCount = await this.dataSource
      .getRepository(PersonalRecord)
      .createQueryBuilder('p')
      .where('p.userId = :userId', { userId })
      .andWhere('p.deletedAt IS NULL')
      .andWhere('p.date BETWEEN :a AND :b', { a: fmtISO(weekStart), b: fmtISO(weekEnd) })
      .getCount();

    const goalMet = weeklyGoal > 0 ? done.length >= weeklyGoal : undefined;

    const wins: string[] = [];
    if (done.length >= 4)
      wins.push(lang === 'en' ? `Strong consistency with ${done.length} sessions.` : `Kiên trì tập luyện với ${done.length} buổi.`);
    if (prCount > 0)
      wins.push(lang === 'en' ? `${prCount} personal record${prCount > 1 ? 's' : ''} set.` : `Đã thiết lập ${prCount} kỷ lục cá nhân.`);
    if (goalMet)
      wins.push(lang === 'en' ? `Weekly goal of ${weeklyGoal} sessions reached.` : `Đã hoàn thành mục tiêu ${weeklyGoal} buổi trong tuần.`);
    if (muscles[0])
      wins.push(lang === 'en' ? `Top focus: ${muscles[0].label} (${muscles[0].pct}%).` : `Trọng tâm hàng đầu: ${muscles[0].label} (${muscles[0].pct}%).`);

    const improvements: string[] = [];
    if (weeklyGoal > 0 && !goalMet)
      improvements.push(lang === 'en' ? `Missed weekly goal — ${done.length}/${weeklyGoal} sessions.` : `Đã bỏ lỡ mục tiêu hàng tuần — ${done.length}/${weeklyGoal} buổi.`);
    if (neglected.length > 0)
      improvements.push(lang === 'en' ? `No volume on: ${neglected.slice(0, 3).join(', ')}.` : `Không có khối lượng trên: ${neglected.slice(0, 3).join(', ')}.`);
    if (muscles[0] && muscles[0].pct > 55)
      improvements.push(lang === 'en' ? `Distribution leans heavy on ${muscles[0].label} (${muscles[0].pct}%). Consider balancing.` : `Phân bổ nặng nghiêng về ${muscles[0].label} (${muscles[0].pct}%). Cân nhắc cân bằng các nhóm cơ.`);

    let coachComment: string;
    if (goalMet && prCount > 0) coachComment = lang === 'en' ? 'Excellent week — consistent and pushing new ground. Recover well.' : 'Một tuần xuất sắc — nhất quán và đạt được những thành tựu mới. Hãy hồi phục tốt.';
    else if (goalMet) coachComment = lang === 'en' ? "You showed up. That's the foundation everything else is built on." : 'Bạn đã đến phòng tập. Đó là nền tảng cho mọi thứ khác.';
    else if (done.length >= 3) coachComment = lang === 'en' ? 'Solid work. Keep the rhythm and the numbers will follow.' : 'Làm tốt lắm. Hãy duy trì nhịp độ, kết quả sẽ đến.';
    else if (done.length >= 1) coachComment = lang === 'en' ? 'A short week — every session still counts. Aim for one more next week.' : 'Một tuần ngắn — mỗi buổi tập vẫn có giá trị. Hãy đặt mục tiêu thêm một buổi nữa vào tuần tới.';
    else coachComment = lang === 'en' ? "Quiet week. When you're ready, ease back in with something light." : 'Tuần hơi trầm. Khi bạn đã sẵn sàng, hãy trở lại với một cái gì đó nhẹ nhàng.';

    return {
      weekStart: fmtISO(weekStart),
      weekEnd: fmtISO(weekEnd),
      sessions: done.length,
      weeklyGoal: weeklyGoal || undefined,
      totalVolume: Math.round(totalVolume),
      totalDurationSec: totalDur,
      muscles,
      neglected,
      prCount,
      goalMet,
      coachComment,
      improvements,
      wins,
    };
  }

  /** computeWorkoutAggregate tối thiểu cho weekly summary (khớp frontend; warm-up counted parity B8). */
  async computeWorkoutAggregate(
    userId: string,
    workoutId: string,
  ): Promise<{
    totalVolume: number;
    totalCardioMin: number;
    totalSets: number;
    durationSec: number;
    muscleVolume: Partial<Record<MuscleGroup, number>>;
    cardioMinutes: Partial<Record<MuscleGroup, number>>;
  }> {
    const manager = this.dataSource.manager;
    const workout = await manager.findOne(Workout, { where: { id: workoutId, userId } });
    const entries = await manager.find(WorkoutExercise, { where: { workoutId } });
    const entryIds = entries.map((e) => e.id);
    const allSets = entryIds.length
      ? await manager.find(WorkoutSet, { where: { workoutExerciseId: In(entryIds) } })
      : [];
    const exIds = [...new Set(entries.map((e) => e.exerciseId))];
    const exs = exIds.length
      ? await manager
          .createQueryBuilder(Exercise, 'e')
          .withDeleted()
          .where('e.id IN (:...exIds)', { exIds })
          .getMany()
      : [];
    const exMap = new Map(exs.map((e) => [e.id, e]));

    let totalVolume = 0;
    let totalCardioMin = 0;
    let totalSets = 0;
    const muscleVolume: Partial<Record<MuscleGroup, number>> = {};
    const cardioMinutes: Partial<Record<MuscleGroup, number>> = {};

    for (const entry of entries) {
      const ex = exMap.get(entry.exerciseId);
      if (!ex) continue;
      const cardio = isCardioExercise(ex);
      const entrySets = allSets.filter((s) => s.workoutExerciseId === entry.id);
      for (const s of entrySets) {
        if (!s.completed) continue;
        totalSets += 1;
        if (cardio) {
          const min = s.durationMin ?? 0;
          totalCardioMin += min;
          cardioMinutes[ex.muscleGroup] = (cardioMinutes[ex.muscleGroup] ?? 0) + min;
          continue;
        }
        const vol = s.weight * s.reps;
        totalVolume += vol;
        muscleVolume[ex.muscleGroup] = (muscleVolume[ex.muscleGroup] ?? 0) + vol;
        ex.secondaryMuscles?.forEach((m) => {
          muscleVolume[m] = (muscleVolume[m] ?? 0) + vol * 0.5;
        });
      }
    }

    return {
      totalVolume,
      totalCardioMin,
      totalSets,
      durationSec: workout?.durationSec ?? 0,
      muscleVolume,
      cardioMinutes,
    };
  }
}

function fmtISO(d: Date | string): string {
  if (typeof d === 'string') return d.slice(0, 10);
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}

/** Monday, local midnight. Khớp frontend getWeekStart. */
function getWeekStart(d = new Date()): Date {
  const x = new Date(d);
  const day = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - day);
  x.setHours(0, 0, 0, 0);
  return x;
}

function formatDuration(sec: number): string {
  if (!sec) return '0m';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}
