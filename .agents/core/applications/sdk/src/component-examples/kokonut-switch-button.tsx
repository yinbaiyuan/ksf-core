import '@ksf/sdk/component-examples/catalog-examples.css';
import { useState } from 'react';
import { ThemeToggle } from '@ksf/sdk/theme-toggle';
import { View } from '@ksf/sdk/view';

export default function Example() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  return (
    <View className="ksf-demo-daylight" theme={theme} align="center" justify="center">
      <ThemeToggle
        appearance="daylight"
        size="large"
        theme={theme}
        onThemeChange={setTheme}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            setTheme(e.key === 'ArrowRight' ? 'light' : 'dark');
          }
        }}
      />
    </View>
  );
}
