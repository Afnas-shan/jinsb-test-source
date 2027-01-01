// GlassBadge for jinsb
// Event-driven only: no timers, no polling.

const BADGE = "SBIconBadgeView";
const SCALE = 0.85;
const TAPPED = 7341; // view tag: this badge was tapped away
const GLASS = 7342;  // view tag: our Liquid Glass layer

// First switched-on entry wins. Values are [red, green, blue, alpha].
const STYLES = [
  ["purple", [0.55, 0.35, 1, 0.9]],
  ["blue",   [0.2, 0.6, 1, 0.9]],
  ["black",  [0.05, 0.05, 0.05, 0.85]],
  ["glass",  [1, 1, 1, 0.12]],
];

let enabled = true;
let hidden = false;  // current setting, cached so hooks stay cheap
let liquid = false;  // Glass badge is the active style
let tint = null;     // cached UIColor, null = stock red badge
let bounce = false;
let tapToHide = false;
let adaptive=false;
let noVibrate=false;
let didEnableTouch = false;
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
  liquid = !!style && style[0] === "glass" && !!cls("UIGlassEffect");
  // Clear background under real glass; flat colors otherwise.
  let ga = Number(pref("glassAlpha")); if(!(ga>=0 && ga<=1)) ga=0.12;
  tint = style ? makeColor(liquid ? [0,0,0,0] : style[1]) : null; globalThis.__ga=ga;
  bounce = enabled && !hidden && !!pref("bounce");
  tapToHide = enabled && !hidden && !!pref("tap");
  adaptive = enabled && !hidden && !!pref("adaptive");
  noVibrate = enabled && !!pref("noVibrate");
}

// Add or remove the system glass behind the number.
function updateGlass(badge) {
  try {
    const old = badge.viewWithTag_(GLASS);
    if (!liquid) {
      if (old) old.removeFromSuperview();
      return;
    }
    if (old) {
      old.setFrame_(badge.bounds()); try{old.setAlpha_(0.35+(globalThis.__ga||0.12)*0.65);}catch(e){}
      return;
    }
    const effect = cls("UIGlassEffect").effectWithStyle_((globalThis.__ga||0.12)>0.5?1:0);
    const glass = cls("UIVisualEffectView").alloc().initWithEffect_(effect);
    glass.setTag_(GLASS);
    glass.setFrame_(badge.bounds());
    glass.setAutoresizingMask_(18); // follow the badge's width and height
    glass.setUserInteractionEnabled_(false);
    try{glass.setAlpha_(0.35+(globalThis.__ga||0.12)*0.65);}catch(e){}
    glass.setCornerConfiguration_(cls("UICornerConfiguration").capsuleConfiguration());
    badge.insertSubview_atIndex_(glass, 0);
  } catch (e) {
    log("[GlassBadge] glass error", e);
  }
}

// Bring back a badge that was tapped away.
function restoreTapped(badge) {
  if (badge.tag() !== TAPPED) return;
  badge.setTag_(0);
  badge.setAlpha_(1);
}

function styleBadge(badge) {
  try {
    if (tapToHide || didEnableTouch) badge.setUserInteractionEnabled_(tapToHide);
    // Hide first, so a color or scale error can't block it.
    if (hidden) badge.setAlpha_(0);
    else if (didHide) badge.setAlpha_(1);
    if (adaptive) { log("[GlassBadge adaptive start]");
      let v=badge;
      for(let i=0;i<6 && v;i++){
        let cn=""; try{cn=String(v.class());}catch(e){}
        if(cn.includes("SBIconView")){
          for(const m of ["icon","applicationBundleIdentifier","bundleIdentifier","displayName"]){
            try{const val=v[m](); if(val) log("[GlassBadge adaptive]",m,String(val).slice(0,160));}catch(e){log("[GlassBadge adaptive err]",m,String(e).slice(0,80));}
          }
          try{const ic=v.icon(); if(ic) for(const m of ["applicationBundleIdentifier","bundleIdentifier","displayName","name"]){try{const val=ic[m](); if(val) log("[GlassBadge adaptive icon]",m,String(val).slice(0,160));}catch(e){}}}catch(e){}
          try{for(const s of v.subviews()) log("[GlassBadge adaptive sub]",String(s.class()));}catch(e){}
        }
        try{v=v.superview();}catch(e){break;}
      }
    }
    updateGlass(badge);
    badge.setOverrideBadgeBackgroundColor_(tint);
    badge.setValue_forKeyPath_(tint ? SCALE : 1, "layer.transform.scale");
  } catch (e) {
    log("[GlassBadge] style error", e);
  }
}

// A spring from one value to rest. Core Animation removes it when done.
function addSpring(layer, keyPath, from, to, damping, duration) {
  const spring = cls("CASpringAnimation").animationWithKeyPath_(keyPath);
  spring.setFromValue_(from);
  spring.setToValue_(to);
  spring.setStiffness_(400);
  spring.setDamping_(damping);
  spring.setDuration_(duration);
  layer.addAnimation_forKey_(spring, "glassBadge." + keyPath);
}

// Pop in, then wiggle to a stop. Plays once.
function playPop(badge) {
  try {
    if (!badge.window()) return; // called on removal too
    const size = tint ? SCALE : 1;
    const layer = badge.layer();
    addSpring(layer, "transform.scale", size * 0.4, size, 14, 0.45);
    addSpring(layer, "transform.rotation.z", 0.14, 0, 12, 0.5); // radians
  } catch (e) {
    log("[GlassBadge] pop error", e);
  }
}

function refresh() {
  readSettings();
  for (const badge of views(BADGE)) {
    restoreTapped(badge);
    styleBadge(badge);
  }
  didEnableTouch = tapToHide;
  didHide = hidden;
}

// Keep SpringBoard from undoing the style.
hook(BADGE, "setAlpha:", (self, orig, alpha) => {
  const tapped = tapToHide && self.tag() === TAPPED;
  orig(hidden || tapped ? 0 : alpha);
});
hook(BADGE, "setOverrideBadgeBackgroundColor:", (self, orig, color) => orig(tint || color));

// Style badges that appear later.
hook(BADGE, "didMoveToWindow", (self, orig) => {
  orig();
  if (hidden || tint || bounce || tapToHide) after(0, () => {
    if (self.window()) restoreTapped(self);
    styleBadge(self);
    if (bounce) playPop(self);
  });
});

// Bigger tap area: badge is small and sits on the icon corner.
hook(BADGE, "pointInside:withEvent:", (self, orig, point, event) => {
  if (!tapToHide) return orig(point, event);
  try {
    const b = self.bounds();
    const x = point.x !== undefined ? point.x : point[0];
    const y = point.y !== undefined ? point.y : point[1];
    return x >= -14 && y >= -14 && x <= b.size.width + 14 && y <= b.size.height + 14;
  } catch (e) { return orig(point, event); }
});
// Tap hides it. Do not pass touch on, or the app opens.
hook(BADGE, "touchesEnded:withEvent:", (self, orig, touches, event) => {
  if (!tapToHide) { orig(touches, event); return; }
  self.setTag_(TAPPED);
  self.setAlpha_(0);
});

onPrefs(refresh);
onSwitch(on => {
  enabled = on;
  refresh();
});
refresh();

// Turn off Apple's default SpringBoard vibration/haptics.
try{hook("UIImpactFeedbackGenerator","impactOccurred",(s,o)=>{if(!noVibrate)o();});}catch(e){}
try{hook("UIImpactFeedbackGenerator","impactOccurredWithIntensity:",(s,o,i)=>{if(!noVibrate)o(i);});}catch(e){}
try{hook("UINotificationFeedbackGenerator","notificationOccurred:",(s,o,i)=>{if(!noVibrate)o(i);});}catch(e){}
try{hook("UISelectionFeedbackGenerator","selectionChanged",(s,o)=>{if(!noVibrate)o();});}catch(e){}
