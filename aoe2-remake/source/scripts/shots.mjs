import { join } from 'node:path';

export default async (api) => {
  const ev = api.evaluate;
  const shot = async (name) => { const f = join(api.outDir, name); await api.capture(f); return f; };
  const out = {};
  await api.sleep(1400);
  out.menu = await shot('01_menu.png');

  await ev(`window.__app.startSkirmish({mode:'skirmish',mapId:'arabia',size:128,seed:20261227,playerCount:2,teamMode:false,civ:'chinese',diff:'normal',resources:'high'})`);
  await api.sleep(9500);
  out.arabia_day = await shot('02_arabia_day.png');

  await ev(`window.__app.engine.setNight(true)`);
  await api.sleep(3600);
  out.arabia_night = await shot('03_arabia_night.png');

  await ev(`window.__app.engine.setNight(false)`);
  await api.sleep(3200);
  await api.key('F1', 'F1', 112);
  await api.sleep(700);
  out.tech = await shot('04_tech_tree.png');
  await api.key('F2', 'F2', 113);
  await api.sleep(700);
  out.diplo = await shot('05_diplomacy.png');
  await api.key('Escape', 'Escape', 27);
  await api.sleep(350);

  await ev(`window.__app.startCampaign('saladin', 1, false)`);
  await api.sleep(5200);
  out.saladin = await shot('06_campaign_saladin.png');

  await ev(`window.__app.startSkirmish({mode:'skirmish',mapId:'blackforest',size:128,seed:42,playerCount:2,teamMode:false,civ:'teutons',diff:'normal',resources:'high'})`);
  await api.sleep(9000);
  out.blackforest = await shot('07_blackforest_day.png');

  await ev(`window.__app.startSkirmish({mode:'regicide',mapId:'rivers',size:128,seed:7,playerCount:2,teamMode:false,civ:'japanese',diff:'normal',resources:'high'})`);
  await api.sleep(8000);
  out.regicide = await shot('08_regicide_rivers.png');

  return out;
};