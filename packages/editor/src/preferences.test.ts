import { loadPreferences } from 'iris-editor-ui';
import { beforeEach, expect, it } from 'vitest';
import { createPreferences } from './preferences.js';

beforeEach(() => localStorage.clear());

it('keeps what another editor saved under the same name', () => {
  const [one, two] = [createPreferences('site'), createPreferences('site')];
  one.output.set({ quality: 0.5 });
  one.flush();
  two.update({ rememberAnnotationStyle: false });
  two.flush();
  expect(loadPreferences('site')).toMatchObject({
    outputQuality: 0.5,
    rememberAnnotationStyle: false,
  });
});
