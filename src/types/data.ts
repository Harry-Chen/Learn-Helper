import type { ContentType, ContentTypeMap } from 'thu-learn-lib';

export type ICardData<T extends SupportedContentType> = ContentTypeMap[T] & {
  courseId: string;
  type: T;
  date: Date;
  ignored: boolean;
  hasRead: boolean;
  starred: boolean;
};

export type NotificationInfo = ICardData<ContentType.NOTIFICATION>;
export type HomeworkInfo = ICardData<ContentType.HOMEWORK>;
export type FileInfo = ICardData<ContentType.FILE>;
export type DiscussionInfo = ICardData<ContentType.DISCUSSION>;
export type QuestionInfo = ICardData<ContentType.QUESTION>;

export type ContentInfo =
  | NotificationInfo
  | HomeworkInfo
  | FileInfo
  | DiscussionInfo
  | QuestionInfo;

export type SupportedContentType = Exclude<ContentType, ContentType.QUESTIONNAIRE>;
