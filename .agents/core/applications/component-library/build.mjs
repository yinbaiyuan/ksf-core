import {fileURLToPath} from 'node:url';
import {buildApplication} from '../sdk/build.mjs';
import {checkExampleSources} from './check-example-sources.mjs';

await checkExampleSources();

// A content-addressed local candidate; building never installs or publishes it.
const result = await buildApplication(fileURLToPath(new URL('.', import.meta.url)), {
  local: true, quiet: true, entries: {window: 'frontend.tsx'},
  // Keep the catalogue and overview independent of the lazy example suites.
  // A separate package file per shared icon or control also costs one file
  // verification at launch, even when the example hasn't been opened.
  chunkGroups: [
    {name: 'catalog', tags: ['$initial'], priority: 30},
    {name: 'overview', test: /[/\\]control-bench\.tsx$/, priority: 20},
    {name: 'icons', test: /[/\\]lucide-react[/\\]/, priority: 10},
    {name: 'examples', test: /[/\\](component-examples|fidelity)[/\\]/, maxSize: 750000},
  ],
});
console.log(JSON.stringify(result));
