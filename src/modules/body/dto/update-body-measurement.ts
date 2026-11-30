import { PartialType } from '@nestjs/mapped-types';
import { CreateBodyMeasurementDto } from './create-body-measurement';

export class UpdateBodyMeasurementDto extends PartialType(CreateBodyMeasurementDto) {}
