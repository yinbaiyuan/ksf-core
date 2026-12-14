import React, {useCallback, useRef} from 'react';
import {useApplicationSDK} from '@ksf/sdk/react';
import {bindTheme} from '@ksf/sdk/theme';
import {ChevronLeft} from 'lucide-react';
import {Button} from '@ksf/sdk/button';
import {Drawer} from '@ksf/sdk/drawer';

// A full-width drawer covers the toolbar and may leave no backdrop to tap.
export function InspectorDrawer({title, onClose, children}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  // The SDK mounts drawers outside the application View's theme boundary.
  const sdk = useApplicationSDK();
  const release = useRef<(() => void) | undefined>(undefined);
  const bindPanel = useCallback((node: HTMLDivElement | null) => {
    release.current?.();
    release.current = node ? bindTheme(node, sdk) : undefined;
  }, [sdk]);
  return <Drawer ref={bindPanel} open side="end" size={420} footer={false} showClose={false} onClose={onClose}
    title={<span className="inspector-drawer-title">
      <Button variant="text" aria-label="返回列表" onClick={onClose} icon={<ChevronLeft size={18}/>}/>
      {title}
    </span>}>
    {children}
  </Drawer>;
}
