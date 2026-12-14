import {type ReactNode} from 'react';
import {MaterialContext} from '../../../../applications/sdk/src/components/material-provider.tsx';
import {appearancePreferences,useInstancePreferences} from '../instance-preferences';
import {HostThemeProvider} from './host-theme';
export {useMaterial,useMaterialStyle,MaterialContext} from '../../../../applications/sdk/src/components/material-provider.tsx';
export function MaterialProvider({children}:{children:ReactNode}){
 const state=useInstancePreferences(appearancePreferences);
 return <MaterialContext.Provider value={{settings:state.value,update:appearancePreferences.update,saved:state.status}}>
  <HostThemeProvider>{children}</HostThemeProvider>
 </MaterialContext.Provider>;
}
