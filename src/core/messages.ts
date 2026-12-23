import type { Application } from '@/applications/log';
import type { InsertResult } from '@/apply/questions';
import type { JobInfo, OpenQuestion } from '@/apply/types';
import type { ProfileKey } from './profile';

/** Messages between the side panel, background worker and content script. */
export type Message =
  | { type: 'DETECT' }
  | { type: 'FILL' }
  | { type: 'GET_RESUME' }
  /** Panel → background: put the filler into this tab, if the user has allowed it there. */
  | { type: 'INJECT'; tabId: number }
  /** Background → panel: the filler has just been put into the page. */
  | { type: 'PAGE_READY' }
  | { type: 'LOG_APPLICATION'; entry: Application; undo?: boolean }
  /** How each field on a site without an adapter was matched, so the user can correct it. */
  | { type: 'GET_FIELDS' }
  | {
      type: 'FIELDS';
      host: string;
      fields: Array<{ label: string; key: ProfileKey | null; guess: ProfileKey | null }>;
    }
  | { type: 'GET_QUESTIONS' }
  | { type: 'QUESTIONS'; url: string; job: JobInfo; questions: OpenQuestion[] }
  /** `url` is the page the draft was written for, so it can't land on another one. */
  | { type: 'INSERT_ANSWER'; url: string; id: string; text: string }
  | { type: 'ATTACH_COVER_LETTER'; url: string; id: string; name: string; base64: string }
  | { type: 'INSERT_RESULT'; result: InsertResult }
  | {
      type: 'DETECT_RESULT';
      adapter: string | null;
      fieldCount: number;
      step: string | null;
      multiStep: boolean;
      /** Date this job was submitted before, if the tracker has it. */
      submitted: string | null;
    }
  | {
      type: 'FILL_RESULT';
      adapter: string;
      step: string | null;
      multiStep: boolean;
      filled: number;
      unfilled: number;
      /** null when this page has no resume upload (e.g. other Workday steps). */
      resumeAttached: boolean | null;
      /** Something the user must do next, shown instead of the usual summary. */
      notice?: string;
      /** Fields on the page the profile has no answer for. */
      noAnswer?: string[];
    }
  | { type: 'RESUME'; resume: { name: string; type: string; base64: string } | null };
