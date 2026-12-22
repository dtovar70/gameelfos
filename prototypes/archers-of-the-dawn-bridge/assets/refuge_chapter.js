const refugeChapter = (() => {
  const key = 'adb-elf-refuge-v1';
  const length = 3;
  const say = (es,en) => languageText(es,en);
  const title = () => say('El Refugio Élfico','The Elven Refuge');
  const number = mission => say(`Nivel ${mission} de ${length}`,`Level ${mission} of ${length}`);
  const isFinal = mission => mission===length;
  const newSave = () => ({ route:3, mission:1, lives:3, cleared:0, complete:false });
  let progress=newSave();

  function load() {
    try {
      const saved=JSON.parse(localStorage.getItem(key));
      if (!Number.isInteger(saved?.mission) || saved.mission<1 || saved.mission>length) return;
      const legacy=saved.route!==3;
      const cleared=legacy ? (saved.complete||saved.mission===3 ? 2 : saved.mission-1)
        : THREE.MathUtils.clamp(Number.isInteger(saved.cleared)?saved.cleared:0,0,length);
      progress={
        route:3,
        mission:legacy&&saved.complete?3:Math.min(saved.mission,cleared+1),
        lives:Number.isInteger(saved.lives)&&saved.lives>0&&saved.lives<=LEVEL_LIVES?saved.lives:LEVEL_LIVES,
        cleared, complete:cleared===length,
      };
    } catch (_) {}
  }
  function save() {
    try { localStorage.setItem(key,JSON.stringify(progress)); } catch (_) {}
  }
  const canPlay = mission => Number.isInteger(mission)&&mission>=1&&mission<=Math.min(length,progress.cleared+1);
  const unlockedNext = () => progress.complete;
  function updateMenu() {
    document.getElementById('refuge-levels-title').textContent=title();
    document.getElementById('original-levels-title').textContent=say('Desafío original','Original Challenge');
    stormwood.updateMenu(unlockedNext());
    for (const button of document.querySelectorAll('[data-refuge-level]')) {
      const mission=Number(button.dataset.refugeLevel), available=canPlay(mission), cleared=progress.cleared>=mission;
      button.disabled=!available;
      button.querySelector('.level-indicator').hidden=!cleared;
      button.querySelector('.level-lock').hidden=available;
      const status=cleared?say('Completado','Complete'):available?say('Disponible','Available'):say('Bloqueado','Locked');
      button.setAttribute('aria-label',`${title()} · ${number(mission)} · ${status}`);
    }
  }
  function start(mission=progress.complete?1:progress.mission,resetLives=false) {
    if (!canPlay(mission)) return;
    if (resetLives || progress.complete && mission===1) progress.lives=LEVEL_LIVES;
    progress.mission=mission;
    save();
    beginRun(isFinal(mission)?3:1,mission);
  }
  function initialize(T,mission) {
    T.lives=progress.lives;
    T.maxLives=LEVEL_LIVES;
    T.archers=T.peak=T.shown=[7,16,1][mission-1];
    T.hornRoar=null;
    T.hornDuration=0;
    T.refuge={mission};
    if (isFinal(mission)) refugeJourney.initialize(T);
    else refugeBridge.initialize(T);
  }
  function spend(T) {
    progress.lives=T.lives||LEVEL_LIVES;
    save();
  }
  function finish(T) {
    const {mission}=T.refuge;
    progress.cleared=Math.max(progress.cleared,mission);
    progress.mission=Math.min(mission+1,length);
    progress.complete=progress.cleared===length;
    progress.lives=T.lives;
    save();
    if (isFinal(mission)) return say('Salvaste el Refugio Élfico. Has desbloqueado la siguiente aventura.',
      'You saved the Elven Refuge and unlocked the next adventure.');
    return say(`Completaste el nivel ${mission} del Refugio Élfico.`,`You completed Level ${mission} of the Elven Refuge.`);
  }
  function draw(T) {
    if (T.end) return;
    if (refugeBridge.night(T)) { refugeBridge.drawNightHud(T); return; }
    const y=hudTextFloor()+94;
    textO(`${title()} · ${number(T.refuge.mission)}`,CX,y,19,'#ffdf9b');
    textO(refugeBridge.cue(T),CX,y+28,17,'#fff0d0');
  }
  return {load,updateMenu,start,initialize,spend,finish,title,isFinal,canPlay,unlockedNext,draw};
})();
