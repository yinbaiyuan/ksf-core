import { AIResultPreview } from '@ksf/sdk/ai-result-preview';
import { Button } from '@ksf/sdk/button';
import type { AITask } from '@ksf/sdk/ai-tasks';
import { useState } from 'react';
import { demoTask } from '@ksf/sdk/component-examples/ai-task-demo';
// Local illustration for the preview. A real app supplies its own client.readImage.
const loadImage = async () => {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 320;
  const p = c.getContext('2d')!;
  const sky = p.createLinearGradient(0, 0, 0, 320);
  sky.addColorStop(0, '#122345');
  sky.addColorStop(1, '#f1aa81');
  p.fillStyle = sky;
  p.fillRect(0, 0, 640, 320);
  p.fillStyle = '#ffe1af';
  p.beginPath();
  p.arc(441, 131, 46, 0, Math.PI * 2);
  p.fill();
  for (const [i, color] of ['#544e6a', '#263958', '#122234'].entries()) {
    p.fillStyle = color;
    p.beginPath();
    p.moveTo(0, 320);
    for (let x = 0; x <= 640; x++)
      p.lineTo(x, 180 + i * 43 + 25 * Math.sin(x / 85 + i * 3) + 10 * Math.cos(x / 33 + i));
    p.lineTo(640, 320);
    p.fill();
  }
  return new Uint8Array(
    await (
      await new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject())))
    ).arrayBuffer(),
  );
};
export default function Example() {
  const [adopted, set] = useState(false);
  const [image, setImage] = useState<AITask>();
  return (
    <div className="ksf-ai-block">
      <Button
        type="button"
        onClick={async () => {
          const task = demoTask('succeeded', '', 'local-landscape');
          const bytes = image ? null : await loadImage();
          setImage(
            bytes
              ? {
                  ...task,
                  outputFormat: 'image',
                  output: {
                    format: 'image',
                    artifacts: [],
                    value: {
                      mediaType: 'image/png',
                      width: 640,
                      height: 320,
                      size: bytes.length,
                      sha256: 'local',
                    },
                  },
                }
              : undefined,
          );
          set(false);
        }}
      >
        {image ? '查看文本示例' : '查看图片示例'}
      </Button>
      <AIResultPreview
        task={image ?? demoTask()}
        loadImage={loadImage}
        imageAlt="暮色中的山岭"
        adopted={adopted}
        onAdopt={() => set(true)}
      />
    </div>
  );
}
