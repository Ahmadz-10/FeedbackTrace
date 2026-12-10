import { Transform, Type } from 'class-transformer';
import {
  IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength,
  Min, MinLength, Validate, ValidatorConstraint, type ValidationArguments,
  type ValidatorConstraintInterface,
} from 'class-validator';

@ValidatorConstraint({ name: 'reviewActionFields', async: false })
class ReviewActionFieldsConstraint implements ValidatorConstraintInterface {
  validate(action: unknown, args: ValidationArguments): boolean {
    const input = args.object as ReviewFindingDto;
    const hasTitle = typeof input.issueTitle === 'string' && input.issueTitle.trim().length > 0;
    const hasSummary = typeof input.issueSummary === 'string' && input.issueSummary.trim().length > 0;

    if (action === 'edit') return hasTitle || hasSummary;
    if (action === 'approve' || action === 'reject') return !hasTitle && !hasSummary;
    return false;
  }

  defaultMessage(args: ValidationArguments): string {
    const input = args.object as ReviewFindingDto;
    return input.action === 'edit'
      ? 'Edit requires a non-empty issueTitle or issueSummary.'
      : 'Only edit actions may contain issueTitle or issueSummary.';
  }
}

export class ReviewFindingDto {
  @IsIn(['approve', 'edit', 'reject'])
  @Validate(ReviewActionFieldsConstraint)
  action!: 'approve' | 'edit' | 'reject';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @Matches(/\S/, { message: 'issueTitle cannot contain only whitespace.' })
  @MaxLength(255)
  issueTitle?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @Matches(/\S/, { message: 'issueSummary cannot contain only whitespace.' })
  @MaxLength(2000)
  issueSummary?: string;
}

export class ImportBatchDto {
  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() || undefined : value)
  @IsString()
  @MaxLength(50)
  surveyPeriod?: string;

  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() || undefined : value)
  @IsString()
  @MaxLength(120)
  serviceDomain?: string;

  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() || undefined : value)
  @IsString()
  @MaxLength(40)
  taxonomyVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  source?: string;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return value;
  })
  @IsBoolean()
  allowProposedAspects?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  maxAspectsPerFeedback?: number;
}
