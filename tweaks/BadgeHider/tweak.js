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
    glass.setFrame_(badge.bounds());
    glass.setAutoresizingMask_(18); // follow the badge's width and height
    glass.setUserInteractionEnabled_(false);
    try{glass.setAlpha_(0.35+(globalThis.__ga||0.12)*0.65);}catch(e){}
    glass.setCornerConfiguration_(cls("UICornerConfiguration").capsuleConfiguration());
    // A separate glass group, so it isn't composited with the icon's glass.
    const group = cls("UIVisualEffectView").alloc()
      .initWithEffect_(cls("UIGlassContainerEffect").alloc().init());
    group.setTag_(GLASS);
    group.setFrame_(badge.bounds());
    group.setAutoresizingMask_(18);
    group.setUserInteractionEnabled_(false);
    group.contentView().addSubview_(glass);
    badge.insertSubview_atIndex_(group, 0);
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

// zPosition only orders siblings, so also raise every wrapper
// between the badge and its icon view.
function raise(badge) {
  try {
    const iconClass = cls("SBIconView");
    const chain = [];
    let v = badge;
    let found = false;
    for (let i = 0; i < 4 && v && v.superview(); i++) {
      chain.push(v);
      v = v.superview();
      if (v.isKindOfClass_(iconClass)) { found = true; break; }
    }
    for (const view of found ? chain : [badge]) {
      view.layer().setZPosition_(999);
      view.superview().bringSubviewToFront_(view);
    }
  } catch (e) {
    log("[GlassBadge] raise error", e);
  }
}

function styleBadge(badge) {
  try {
    raise(badge);
    if (tapToHide || didEnableTouch) badge.setUserInteractionEnabled_(tapToHide);
    // Hide first, so a color or scale error can't block it.
    if (hidden) badge.setAlpha_(0);
    else if (didHide) badge.setAlpha_(1);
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
    addSpring(layer, "transform.rotation.z", 0.35, 0, 8, 0.7); // radians
  } catch (e) {
    log("[GlassBadge] pop error", e);
  }
}

function refresh() {
  readSettings();
  for (const badge of views(BADGE)) {
    try{const g=badge.viewWithTag_(GLASS); if(g) g.removeFromSuperview();}catch(e){}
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

// SpringBoard can reorder views on relayout, so raise again.
hook(BADGE, "layoutSubviews", (self, orig) => {
  orig();
  if (!hidden && tint) raise(self);
});

// Style badges that appear later.
hook(BADGE, "didMoveToWindow", (self, orig) => {
  orig();
  if (hidden || tint || bounce || tapToHide) after(0, () => {
    if (self.window()) restoreTapped(self);
    styleBadge(self);
    if (bounce) playPop(self);
  });
});

onPrefs(refresh);
onSwitch(on => {
  enabled = on;
  refresh();
});
refresh();

