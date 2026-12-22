/** @jest-environment node */
import { ALL_TYPES, VERSION_1 } from '@/services/form-engine/testing';

import { isPage, pageOf, PAGES, stepNumber } from './pages';

it('the pages stand in five steps', () => {
  expect(PAGES.map((page) => [page, stepNumber(page)])).toEqual([
    ['meeting', 1],
    ['consent', 1],
    ['place', 2],
    ['household', 3],
    ['added', 3],
    ['members', 4],
    ['respondent', 4],
    ['review', 5],
  ]);
  expect([isPage('members'), isPage('toString'), isPage('')]).toEqual([true, false, false]);
});

it('every question of version 1 has its page, and none is an added one', () => {
  const byPage = Map.groupBy(VERSION_1.questions, pageOf);
  const codes = Object.fromEntries(
    [...byPage].map(([page, asked]) => [page, asked.map(({ code }) => code)]),
  );
  expect(codes).toMatchObject({
    consent: ['consent_count', 'consent_contact'],
    respondent: ['respondent'],
  });
  expect(Object.keys(codes)).toEqual(['consent', 'household', 'respondent', 'members']);
  expect(codes['household']).toHaveLength(9);
  expect(codes['members']).toHaveLength(11);
});

it('what the data team added stands on a page of its own, or in the card of a person', () => {
  const added = ALL_TYPES.questions.filter(({ core }) => !core);
  expect(added.map((question) => [question.code, pageOf(question)])).toEqual([
    ...['q001', 'q002', 'q003', 'q004', 'q005', 'q006'].map((code) => [code, 'added']),
    ...['q007', 'q008'].map((code) => [code, 'members']),
  ]);
});
