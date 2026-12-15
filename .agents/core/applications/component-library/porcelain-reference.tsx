import board from '@ksf/sdk/porcelain-reference.png?inline';

export const referencePath = './src/porcelain-reference.png';

export function PorcelainReference() {
  return (
    <figure className="porcelain-reference">
      <figcaption>陶瓷材质对照 · 同一行比较同一物件，观察铃身能否遮住斜纹</figcaption>
      <div tabIndex={0} role="region" aria-label="陶瓷材质对照图">
        <img src={board} width="1520" height="580"
          alt="书签、铃铛和链环的同形对照。左列陶瓷亮带沿曲面转折，底色饱满。右侧依次是塑料泛白、金属明暗硬切、玻璃透底。" />
      </div>
    </figure>
  );
}
