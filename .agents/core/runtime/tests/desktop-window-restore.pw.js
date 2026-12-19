async page => {
  // Run via Playwright CLI run-code on a fresh desktop-browser-fixture.mjs
  // with the content timeline and project packages. Never use a daily profile.
  if (!page.url().startsWith('http://127.0.0.1:') || !(await page.title()).includes('桌面验收')) {
    throw Error('Expected the isolated desktop fixture');
  }
  await page.setViewportSize({width:1600,height:950});
  page.setDefaultTimeout(6500);
  const tabs=page.locator('.work-tab');
  const area=page.locator('.os-window-area');
  const project=page.locator('button[data-dock-app="com.ksf.projects"]');
  const timeline=page.locator('button[data-dock-app="com.yinbaiyuan.content-timeline"]');
  const select=async index=>{
    await tabs.nth(index).click();
    await tabs.nth(index).and(page.locator('[aria-current=true]')).waitFor();
  };
  const check=async ()=>{
    await area.locator('.os-window:visible').nth(1).waitFor();
    const positions=await area.evaluate(host=>{
      const base=host.getBoundingClientRect();
      return [...host.querySelectorAll('.os-window')].map(node=>{
        const rect=node.getBoundingClientRect();
        return [rect.left-base.left,rect.top-base.top,rect.width,rect.height-base.height];
      }).filter(rect=>rect[2]>0).sort((a,b)=>a[0]-b[0]);
    });
    // Offscreen frames can satisfy :visible. Check both halves in host coordinates.
    if(JSON.stringify(positions)!==JSON.stringify([[0,0,794,0],[806,0,794,0]])){
      throw Error('Unexpected split bounds '+JSON.stringify(positions));
    }
    return positions;
  };
  const pair=async()=>{
    await timeline.click();
    await area.getByRole('region',{name:/工业化内容生产窗口/}).waitFor();
    await project.click();
    await area.getByRole('region',{name:/KSF项目窗口/}).waitFor();
    await project.click({button:'right'});
    await page.getByRole('menuitem',{name:'窗口操作'}).click();
    await page.getByRole('menuitem',{name:'最近两窗并排'}).click();
    await page.waitForTimeout(450);
    await check();
  };
  await tabs.nth(1).waitFor();
  if(await area.locator('.os-window').count())throw Error('Use a fresh fixture profile');
  await pair();
  await select(1);
  await pair();
  await select(0);
  await check();
  const results=[];
  for(const next of [1,0]){
    await page.reload();
    await area.locator('.os-window').nth(3).waitFor({state:'attached',timeout:12000});
    await check();
    await select(next);
    results.push(await check());
    await page.mouse.move(400,200);
    await tabs.nth(next).hover();
    await page.locator('.work-switcher .work-tile[aria-current=true] .summit-window-outline').nth(1).waitFor();
    await page.keyboard.press('Escape');
    await select(1-next);
    await check();
    await select(next);
    await check();
  }
  return {restored:results};
}
