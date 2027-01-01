// GlassBadge for jinsb
// Event-driven only: no timers, no polling.

const BADGE = "SBIconBadgeView";
const SCALE = 0.85;

// First switched-on entry wins. Values are [red, green, blue, alpha].
const STYLES = [
  ["purple", [0.55, 0.35, 1, 0.9]],
  ["blue",   [0.2, 0.6, 1, 0.9]],
  ["black",  [0.05, 0.05, 0.05, 0.85]],
  ["adaptive", null],
  ["glass",  [1, 1, 1, 0.12]],
];

let enabled = true;
let hidden = false;  // current setting, cached so hooks stay cheap
let tint = null;     // cached UIColor, null = stock red badge
let bounce = false;
let didHide = false; // restore alpha only if this tweak changed it

function makeColor(rgba) {
  try {
    return cls("UIColor").colorWithRed_green_blue_alpha_(...rgba);
  } catch (e) {
    log("[GlassBadge] color error", e);
    return null;
  }
}

function readSettings() {
  hidden = enabled && !!pref("hide");
  const style = enabled && !hidden && STYLES.find(([key]) => pref(key));
  tint = style ? makeColor(style[1]) : null;
  bounce = enabled && !hidden && !!pref("bounce");
}

function styleBadge(badge) {
  try {
    badge.setUserInteractionEnabled_(true); let useTint=tint;
    if(pref("adaptive") && enabled && !hidden){
      try{
        let v=badge.superview(), img=null;
        for(let i=0;i<4 && v;i++){ try{ img=v.iconImage?v.iconImage():null; }catch(e){} if(img) break; try{ img=v.image?v.image():null; }catch(e){} if(img) break; v=v.superview(); }
        if(img && img.averageColor) useTint=img.averageColor();
      }catch(e){ log("[GlassBadge] adaptive",e); }
    }
    badge.setOverrideBadgeBackgroundColor_(useTint);
    badge.setValue_forKeyPath_(tint ? SCALE : 1, "layer.transform.scale");
    if (hidden) badge.setAlpha_(0);
    else if (didHide) badge.setAlpha_(1);
  } catch (e) {
    log("[GlassBadge] style error", e);
  }
}

// One short spring, run by Core Animation. It removes itself when done.
function playBounce(badge) {
  try {
    if (!badge.window()) return;
    const size = tint ? SCALE : 1;
    const pop = cls("CAKeyframeAnimation").animationWithKeyPath_("transform.scale");
    pop.setValues_([size*0.5, size*1.18, size*0.92, size*1.06, size]);
    pop.setKeyTimes_([0, 0.35, 0.6, 0.8, 1]);
    pop.setDuration_(0.65);
    const wiggle = cls("CAKeyframeAnimation").animationWithKeyPath_("transform.rotation.z");
    wiggle.setValues_([0, -0.14, 0.12, -0.06, 0]);
    wiggle.setKeyTimes_([0, 0.3, 0.55, 0.8, 1]);
    wiggle.setDuration_(0.65);
    const group = cls("CAAnimationGroup").animation();
    group.setAnimations_([pop, wiggle]);
    group.setDuration_(0.65);
    badge.layer().addAnimation_forKey_(group, "glassBounce");
  } catch (e) { log("[GlassBadge] bounce error", e); }
}
let lastBounce=0;
function maybeBounce(badge){
 const now=Date.now();
 if(bounce && now-lastBounce>800){ lastBounce=now; playBounce(badge); }
}
hook(BADGE,"touchesBegan:withEvent:",(self,orig,t,e)=>{
 orig(t,e);
 try{ playBounce(self); after(0.35,()=>self.setAlpha_(0)); after(5,()=>{ if(!hidden){ self.setAlpha_(1); playBounce(self); } }); }catch(err){}
});
function refresh() {
  readSettings();
  for (const badge of views(BADGE)) { styleBadge(badge); if (bounce) playBounce(badge); }
  didHide = hidden;
}

// Keep SpringBoard from undoing the style.
hook(BADGE, "setAlpha:", (self, orig, alpha) => { readSettings(); return orig(hidden ? 0 : alpha); });
hook(BADGE, "setOverrideBadgeBackgroundColor:", (self, orig, color) => { readSettings(); return orig(tint || color); });

// Style badges that appear later.
hook(BADGE,"_configureForText:highlighted:",(self,orig,t,h)=>{ const old=self.text(); orig(t,h); readSettings(); if(bounce && old!==t) after(0,()=>playBounce(self)); });
hook(BADGE, "didMoveToWindow", (self, orig) => {
  orig();
  readSettings(); after(0, () => { styleBadge(self); maybeBounce(self); });
});

try{onPrefs(refresh);}catch(e){log('[GlassBadge] onPrefs not available');}
onSwitch(on => {
  enabled = on;
  refresh();
});
refresh();
