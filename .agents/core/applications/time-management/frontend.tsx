import {mountReact} from '@ksf/sdk/react';import type {ApplicationSDK} from '@ksf/sdk/application-sdk';import '@ksf/sdk/theme.css';import {Provider} from './ui/state';import {App} from './ui/app';import './style.css';import './ui/reference-lists.css';
import './ui/desk/textures.css';
import './ui/desk/materials.css';
import './ui/desk/toolbar.css';
import './ui/desk/workspace.css';
import './ui/desk/editors.css';
import './ui/desk/views.css';
export function mount(container:HTMLElement,sdk:ApplicationSDK){return mountReact(()=> <Provider><App/></Provider>,container,sdk);}
