import '@ksf/sdk/component-examples/catalog-examples.css';
import { useState } from 'react';
import { Grid, GridItem } from '@ksf/sdk/grid';
import { ToggleGroup } from '@ksf/sdk/toggle-group';
import { Button } from '@ksf/sdk/button';
export function GridBasicExample() {
  const [columns, set] = useState('3'),
    [merged, merge] = useState(true);
  return (
    <div className="ksf-atlas">
      <div className="ka-bar">
        <ToggleGroup
          label="网格列数"
          size="small"
          value={columns}
          options={['2', '3', '4'].map((value) => ({ value, label: value + ' 列' }))}
          onValueChange={set}
        />
        <Button size="small" aria-pressed={merged} onClick={() => merge((v) => !v)}>
          {merged ? '取消跨列' : '首项跨列'}
        </Button>
      </div>
      <div className="ka-stage">
        <Grid columns={+columns} gap={8} className="ka-grid">
          {Array.from({ length: +columns * 2 - Number(merged) }, (_, i) => (
            <GridItem columnSpan={i === 0 && merged ? 2 : 1} key={i}>
              {i === 0 && merged ? '01  ·  跨 2 列' : '0' + (i + 1)}
            </GridItem>
          ))}
        </Grid>
      </div>
      <small>两行 · {columns} 列 · 列间距 8 px</small>
    </div>
  );
}
