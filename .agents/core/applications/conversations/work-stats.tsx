import { mountReact, type ApplicationSDK } from '@ksf/sdk/react';
import { WorkStatsWidget } from './src/desktop/work-stats';
export function mount(container:HTMLElement,sdk:ApplicationSDK){
  const view=mountReact(WorkStatsWidget,container,sdk);
  // This card only reads aggregates. The full application has its own lifecycle.
  const unregister=sdk.onCloseRequest?.(()=>({status:'ready',validate:()=>container.isConnected}));
  return {dispose(){unregister?.();view.dispose();}};
}
