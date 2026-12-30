/** The shortest way to open a photo and get the edited one back, for each thing people build with. */

export interface Example {
  readonly code: string;
  readonly note: string;
  /** Its own guide. The others are read from the first page of the docs. */
  readonly guide?: readonly [name: string, address: string];
  /** Uses the two files instead of the package. */
  readonly hasNoBuild?: boolean;
}

export const EXAMPLES: Readonly<Record<string, Example>> = {
  js: {
    note: 'Without container it covers the whole screen.',
    code: `import { openEditor } from 'iris-editor';
import 'iris-editor/styles.css';

openEditor({
  src: 'photo.jpg',
  container: document.getElementById('editor'),
}).on('process', ({ dest }) => upload(dest));`,
  },
  html: {
    hasNoBuild: true,
    note: 'Works on any page, with no build step.',
    guide: ['HTML', 'frameworks#the-element'],
    code: `<link rel="stylesheet" href="iris.css" />
<script type="module" src="iris.js"></script>

<iris-editor src="photo.jpg" style="height: 600px"></iris-editor>
<script>
  document.querySelector('iris-editor')
    .addEventListener('iris-process', (e) => upload(e.detail.dest));
</script>`,
  },
  react: {
    note: 'For React 18 and later.',
    guide: ['React', 'frameworks#react'],
    code: `import { IrisEditor } from 'iris-editor/react';
import 'iris-editor/styles.css';

export const PhotoEditor = () => (
  <IrisEditor src="photo.jpg" style={{ height: 600 }}
    onProcess={({ dest }) => upload(dest)} />
);`,
  },
  vue: {
    note: 'Needs a line in vite.config.js: see the guide.',
    guide: ['Vue', 'frameworks#vue'],
    code: `<script setup>
import 'iris-editor/element';
import 'iris-editor/styles.css';
</script>
<template>
  <iris-editor src="photo.jpg" style="height: 600px"
    @iris-process="upload($event.detail.dest)" />
</template>`,
  },
  svelte: {
    note: 'For Svelte 5.',
    guide: ['Svelte', 'frameworks#svelte'],
    code: `<script>
  import 'iris-editor/element';
  import 'iris-editor/styles.css';
</script>

<iris-editor src="photo.jpg" style="height: 600px"
  oniris-process={(e) => upload(e.detail.dest)}></iris-editor>`,
  },
  angular: {
    note: 'Add iris-editor/styles.css to angular.json.',
    guide: ['Angular', 'frameworks#angular'],
    code: `import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import 'iris-editor/element';
@Component({
  selector: 'app-photo-editor', schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: \`<iris-editor src="photo.jpg" style="height: 600px"
    (iris-process)="upload($any($event).detail.dest)"></iris-editor>\`,
})
export class PhotoEditor { upload(photo: File) {} }`,
  },
};
