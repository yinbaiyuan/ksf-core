import {buildApplication} from '../sdk/build.mjs';
import {fileURLToPath} from 'node:url';
import './tools/embed-native.mjs';
const root=fileURLToPath(new URL('.',import.meta.url));
await buildApplication(root,{storeDirectory:process.env.KSF_TIME_BUILD_STORE??fileURLToPath(new URL('../builtin',import.meta.url))});
