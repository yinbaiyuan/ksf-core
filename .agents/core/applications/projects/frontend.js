import {mountReact} from '@ksf/sdk/react';
import {ProjectsApp} from './projects-app.tsx';
import './projects.css';
import './catalog.css';
import './workspace.css';
import './context-navigation.css';
import './reader.css';
import './file-reading.css';

export function mount(container,sdk){return mountReact(ProjectsApp,container,sdk);}
