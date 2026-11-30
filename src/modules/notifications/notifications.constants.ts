import { MuscleGroup } from '../../common/enums/forge.enums';

/** Bump khi phát hành tính năng mới (What's New). Khớp frontend APP_VERSION. */
export const APP_VERSION = '1.1.0';

export interface WhatsNewEntry {
  version: string;
  title: { en: string; vi: string };
  subtitle: { en: string; vi: string };
  body: { en: string; vi: string };
}

/** Ordered newest → oldest. Add new entries to the top. key `whats_new:<version>`. */
export const WHATS_NEW: WhatsNewEntry[] = [
  {
    version: '1.2.6',
    title: { en: 'Superset training is here', vi: 'Đã có Superset Training' },
    subtitle: {
      en: 'Combine exercises for back-to-back training',
      vi: 'Ghép các bài tập để thực hiện liên tiếp',
    },
    body: {
      en: 'Combine exercises for back-to-back training. During a workout, open the ⋮ menu on an exercise and choose “Superset with previous exercise”. The exercise will be grouped with the one above it. You can group multiple consecutive exercises to create a superset chain.',
      vi: 'Ghép các bài tập để thực hiện liên tiếp. Trong lúc tập, mở menu ⋮ ở một bài tập và chọn “Ghép superset với bài trước”. Bài tập sẽ được nhóm với bài tập ngay phía trên nó. Bạn có thể nhóm nhiều bài tập liên tiếp để tạo chuỗi superset.',
    },
  },
  {
    version: '1.2.5',
    title: { en: 'History filters are here', vi: 'Đã có bộ lọc lịch sử tập luyện' },
    subtitle: {
      en: "Find the workouts you're looking for faster",
      vi: 'Tìm lại buổi tập bạn cần nhanh hơn',
    },
    body: {
      en: "You can now filter your workout history by date, template, and location. Whether you're looking for a specific workout or reviewing your training over a certain period, History Filters make it easier to find and follow your progress.",
      vi: 'Giờ đây bạn có thể lọc lịch sử tập luyện theo thời gian, mẫu và địa điểm. Dù bạn đang tìm một buổi tập cụ thể hay muốn xem lại quá trình tập luyện trong một khoảng thời gian, Bộ Lọc Lịch Sử giúp bạn tìm kiếm và theo dõi tiến trình dễ dàng.',
    },
  },
  {
    version: '1.2.4',
    title: { en: 'Training heatmap is here', vi: 'Đã có Bản đồ nhiệt tập luyện' },
    subtitle: {
      en: 'Visualize your consistency over time',
      vi: 'Trực quan hóa sự kiên trì và tần suất tập luyện',
    },
    body: {
      en: 'Track your workout consistency at a glance with the new training heatmap. Filter activity by 3, 6, or 12 months, view total volume and sessions per day, and stay motivated as you build your routine. Check it out now in the Statistics tab.',
      vi: 'Theo dõi tần suất và sự kiên trì tập luyện trực quan hơn với bản đồ nhiệt mới. Dễ dàng lọc theo 3, 6 hoặc 12 tháng, chạm để xem chi tiết số buổi tập và khối lượng tạ (volume) từng ngày để duy trì động lực. Xem ngay trong trang Thống kê.',
    },
  },
  {
    version: '1.2.3',
    title: { en: 'Cardio tracking is here', vi: 'Đã hỗ trợ theo dõi Cardio' },
    subtitle: {
      en: 'Track cardio by time, not reps',
      vi: 'Theo dõi Cardio theo thời gian thay vì số reps',
    },
    body: {
      en: 'Forge now supports Cardio as a dedicated training type. Cardio exercises use minutes instead of reps and no longer require weight, making it easier to track running, cycling, walking, and other time-based cardio sessions.',
      vi: 'Forge giờ đây hỗ trợ Cardio như một loại hình tập luyện riêng. Các bài Cardio sử dụng số phút thay vì số reps và không yêu cầu mức tạ, giúp bạn dễ dàng theo dõi chạy bộ, đạp xe, đi bộ và các bài tập Cardio dựa trên thời gian.',
    },
  },
  {
    version: '1.1.2',
    title: { en: 'Your progress deserves to be seen', vi: 'Thành quả của bạn xứng đáng được chia sẻ' },
    subtitle: { en: 'A new way to share every workout', vi: 'Một cách mới để chia sẻ mỗi buổi tập' },
    body: {
      en: 'Capture your best post-workout photo and let Forge automatically overlay your workout summary. You can also create a shareable image from any previous workout in History. Multiple layouts, customizable colors, and social-ready exports are included. Finish your next workout to unlock and try this feature.',
      vi: 'Chụp lại khoảnh khắc sau buổi tập và để Forge tự động thêm các chỉ số tập luyện lên ảnh. Bạn cũng có thể tạo ảnh từ bất kỳ buổi tập nào trong Lịch sử. Hỗ trợ nhiều bố cục, tùy chỉnh màu sắc và xuất ảnh sẵn sàng để chia sẻ lên mạng xã hội. Hoàn thành buổi tập tiếp theo để mở khóa và trải nghiệm tính năng này.',
    },
  },
  {
    version: '1.1.1',
    title: { en: 'New muscle group added', vi: 'Đã thêm nhóm cơ mới' },
    subtitle: {
      en: 'Track your Adductor training more accurately',
      vi: 'Theo dõi bài tập cơ khép đùi chính xác hơn',
    },
    body: {
      en: 'Forge now includes a dedicated Adductors muscle group. Hip Adduction exercises and other adductor-focused movements can now be logged separately for more accurate muscle distribution and training statistics.',
      vi: 'Forge hiện đã bổ sung nhóm cơ Adductors (cơ khép đùi). Các bài tập Hip Adduction và những bài tập tập trung vào cơ khép đùi giờ đây có thể được ghi lại rõ ràng, giúp thống kê phân bổ nhóm cơ và quá trình tập luyện chính xác hơn.',
    },
  },
  {
    version: '1.1.0',
    title: { en: 'Notifications are here', vi: 'Thông báo đã có mặt' },
    subtitle: {
      en: 'A quieter way to catch up on your training',
      vi: 'Một cách yên tĩnh hơn để theo dõi việc tập luyện của bạn',
    },
    body: {
      en: 'Forge now has an inbox. You will receive a weekly training summary every Monday with your sessions, muscle distribution, PRs, and coaching notes. This is where future insights, achievements, and app updates will live too.',
      vi: 'Forge hiện có hộp thư đến. Bạn sẽ nhận được tóm tắt đào tạo hàng tuần vào mỗi thứ Hai với các buổi tập của bạn, phân phối cơ bắp, kỉ lục cá nhân và ghi chú huấn luyện. Đây cũng là nơi lưu trữ các thông tin chi tiết, thành tựu và cập nhật ứng dụng trong tương lai.',
    },
  },
];

export type Bucket = 'legs' | 'back' | 'chest' | 'shoulders' | 'arms' | 'core' | 'cardio';
export const BUCKET: Record<MuscleGroup, Bucket> = {
  quads: 'legs',
  hamstrings: 'legs',
  glutes: 'legs',
  adductors: 'legs',
  calves: 'legs',
  back: 'back',
  chest: 'chest',
  shoulders: 'shoulders',
  biceps: 'arms',
  triceps: 'arms',
  forearms: 'arms',
  core: 'core',
  cardio: 'cardio',
};
export const BUCKET_LABEL: Record<Bucket, string> = {
  legs: 'Legs',
  back: 'Back',
  chest: 'Chest',
  shoulders: 'Shoulders',
  arms: 'Arms',
  core: 'Core',
  cardio: 'Cardio',
};

export const NOTIFY_MUSCLE_GROUPS: MuscleGroup[] = Object.values(MuscleGroup);
