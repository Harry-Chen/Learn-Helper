import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import {
  ContentType,
  type CourseContent,
  type CourseInfo,
  type SemesterInfo,
  SemesterType,
} from 'thu-learn-lib';

import type {
  ContentInfo,
  DiscussionInfo,
  FileInfo,
  HomeworkInfo,
  ICardData,
  NotificationInfo,
  QuestionInfo,
  SupportedContentType,
} from '../../types/data';

interface IContentIgnore {
  [courseId: string]: {
    [type: string]: boolean;
  };
}

export interface DataState {
  semesters: string[]; // all available semesters return by Web Learning
  semester: SemesterInfo; // current semester of Learn Helper
  fetchedSemester: SemesterInfo; // current semester of Web Learning
  insistSemester: boolean;
  courseMap: Record<string, CourseInfo>;
  notificationMap: Record<string, NotificationInfo>;
  fileMap: Record<string, FileInfo>;
  homeworkMap: Record<string, HomeworkInfo>;
  discussionMap: Record<string, DiscussionInfo>;
  questionMap: Record<string, QuestionInfo>;
  lastUpdateTime: Date;
  updateFinished: boolean;
  contentIgnore: IContentIgnore;
}

const semesterPlaceholder: SemesterInfo = {
  id: '',
  startDate: new Date(),
  endDate: new Date(),
  startYear: 0,
  endYear: 0,
  type: SemesterType.UNKNOWN,
};

const initialState: DataState = {
  semesters: [],
  semester: semesterPlaceholder,
  fetchedSemester: semesterPlaceholder,
  insistSemester: false,
  courseMap: {},
  notificationMap: {},
  fileMap: {},
  homeworkMap: {},
  discussionMap: {},
  questionMap: {},
  lastUpdateTime: new Date(0),
  updateFinished: false,
  contentIgnore: {},
};

function update<T extends SupportedContentType>(
  oldData: Record<string, ContentInfo>,
  contentType: T,
  fetchedData: CourseContent<T>,
) {
  const result: Record<string, ICardData<T>> = {};
  for (const [courseId, contents] of Object.entries(fetchedData)) {
    for (const content of contents) {
      const old = oldData[content.id];
      const date =
        'deadline' in content
          ? content.deadline
          : 'uploadTime' in content
            ? content.uploadTime
            : content.publishTime;
      const newGrade =
        'deadline' in content &&
        content.gradeTime &&
        (old?.type !== ContentType.HOMEWORK ||
          content.gradeTime.getTime() !== old.gradeTime?.getTime());
      const card = {
        ...content,
        courseId,
        type: contentType,
        date,
        ignored: old?.ignored ?? false,
        hasRead: !!old?.hasRead && date.getTime() === old.date.getTime() && !newGrade,
        starred: old?.starred ?? false,
      };
      result[content.id] = card;
    }
  }

  return result;
}

interface ToggleStatePayload {
  id: string;
  type: SupportedContentType;
  state: boolean;
}

const IGNORE_UNSET_ALL = {
  [ContentType.NOTIFICATION]: false,
  [ContentType.FILE]: false,
  [ContentType.HOMEWORK]: false,
  [ContentType.QUESTION]: false,
  [ContentType.DISCUSSION]: false,
};

export const dataSlice = createSlice({
  name: 'data',
  initialState,
  reducers: {
    newSemester: (state, action: PayloadAction<SemesterInfo>) => {
      state.fetchedSemester = action.payload;
    },
    insistSemester: (state, action: PayloadAction<boolean>) => {
      state.insistSemester = action.payload;
    },
    updateSemesterList: (state, action: PayloadAction<string[]>) => {
      state.semesters = action.payload;
    },
    updateSemester: (state, action: PayloadAction<SemesterInfo>) => {
      state.semester = action.payload;
    },
    syncSemester: (state) => {
      state.semester = state.fetchedSemester;
    },
    updateCourses: (state, action: PayloadAction<CourseInfo[]>) => {
      action.payload.sort((a, b) => a.id.localeCompare(b.id));
      state.courseMap = Object.fromEntries(action.payload.map((course) => [course.id, course]));
      for (const cid of Object.keys(state.contentIgnore)) {
        if (!state.courseMap[cid]) delete state.contentIgnore[cid];
      }
      for (const cid of Object.keys(state.courseMap)) {
        state.contentIgnore[cid] ??= { ...IGNORE_UNSET_ALL };
      }
    },
    updateNotification: (state, action: PayloadAction<CourseContent<ContentType.NOTIFICATION>>) => {
      state.notificationMap = update(
        state.notificationMap,
        ContentType.NOTIFICATION,
        action.payload,
      );
      state.lastUpdateTime = new Date();
      state.updateFinished = false;
    },
    updateFile: (state, action: PayloadAction<CourseContent<ContentType.FILE>>) => {
      state.fileMap = update(state.fileMap, ContentType.FILE, action.payload);
      state.lastUpdateTime = new Date();
      state.updateFinished = false;
    },
    updateHomework: (state, action: PayloadAction<CourseContent<ContentType.HOMEWORK>>) => {
      state.homeworkMap = update(state.homeworkMap, ContentType.HOMEWORK, action.payload);
      state.lastUpdateTime = new Date();
      state.updateFinished = false;
    },
    updateDiscussion: (state, action: PayloadAction<CourseContent<ContentType.DISCUSSION>>) => {
      state.discussionMap = update(state.discussionMap, ContentType.DISCUSSION, action.payload);
      state.lastUpdateTime = new Date();
      state.updateFinished = false;
    },
    updateQuestion: (state, action: PayloadAction<CourseContent<ContentType.QUESTION>>) => {
      state.questionMap = update(state.questionMap, ContentType.QUESTION, action.payload);
      state.lastUpdateTime = new Date();
      state.updateFinished = false;
    },
    updateFinished: (state) => {
      state.updateFinished = true;
    },
    toggleReadState: (state, action: PayloadAction<ToggleStatePayload>) => {
      const content = state[`${action.payload.type}Map`][action.payload.id];
      if (content) content.hasRead = action.payload.state;
    },
    toggleStarState: (state, action: PayloadAction<ToggleStatePayload>) => {
      const content = state[`${action.payload.type}Map`][action.payload.id];
      if (content) content.starred = action.payload.state;
    },
    toggleIgnoreState: (state, action: PayloadAction<ToggleStatePayload>) => {
      const content = state[`${action.payload.type}Map`][action.payload.id];
      if (content) content.ignored = action.payload.state;
    },
    toggleContentIgnore: (state, action: PayloadAction<ToggleStatePayload>) => {
      const ignore = state.contentIgnore[action.payload.id];
      if (ignore) ignore[action.payload.type] = action.payload.state;
    },
    resetContentIgnore: (state) => {
      state.contentIgnore = Object.fromEntries(
        Object.keys(state.courseMap).map((cid) => [cid, { ...IGNORE_UNSET_ALL }]),
      );
      state.updateFinished = false;
    },
    markAllRead: (state) => {
      for (const c of Object.values(state.notificationMap)) c.hasRead = true;
      for (const c of Object.values(state.fileMap)) c.hasRead = true;
      for (const c of Object.values(state.homeworkMap)) c.hasRead = true;
      for (const c of Object.values(state.discussionMap)) c.hasRead = true;
      for (const c of Object.values(state.questionMap)) c.hasRead = true;
    },
    clearAllData: () => {
      return initialState;
    },
    clearFetchedData: (state) => {
      state.courseMap = {};
      state.notificationMap = {};
      state.fileMap = {};
      state.homeworkMap = {};
      state.discussionMap = {};
      state.questionMap = {};
      state.lastUpdateTime = new Date(0);
    },
    loadData: (_state, action: PayloadAction<Partial<DataState>>) => {
      return { ...initialState, ...action.payload };
    },
  },
});

export default dataSlice.reducer;
