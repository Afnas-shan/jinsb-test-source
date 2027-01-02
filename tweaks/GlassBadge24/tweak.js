// GlassBadge by Afnas, for jinsb
// Event-driven only: no timers, no polling.

const BADGE = "SBIconBadgeView";
const SCALE = 0.85;
const GLASS_TAG = 7342;
const GLOW_TAG = 7343;

// First switched-on entry wins. Values are [red, green, blue, alpha].
// Glass uses a clear background so the system glass shows through.
const STYLES = [
  ["purple", [0.55, 0.35, 1, 0.9]],
  ["blue", [0.2, 0.6, 1, 0.9]],
  ["black", [0.05, 0.05, 0.05, 0.85]],
  ["glass", [0, 0, 0, 0]],
];

// Cached settings, so hooks stay cheap.
let enabled = true;
let hidden = false;
let liquid = false;
let bounce = false;
let tint = null; // null = stock badge
let glassAlpha = 0.12;
let glow = false;
let glowColor = null;
let didHide = false; // restore alpha only if this tweak changed it

function attempt(label, work) {
  try {
    work();
  } catch (e) {
    log("[GlassBadge] " + label + " error", e);
  }
}

function readSettings() {
  glow = enabled && !!pref("glow"); // the glow replaces the badge
  hidden = glow || (enabled && !!pref("hide"));
  bounce = enabled && !hidden && !!pref("bounce");

  const value = Number(pref("glassAlpha"));
  glassAlpha = value >= 0 && value <= 1 ? value : 0.12;

  // Without system glass, the Glass switch leaves the stock badge.
  const hasGlass = !!cls("UIGlassEffect");
  const picked = enabled && STYLES.find(([key]) => pref(key) && (key !== "glass" || hasGlass));
  const style = !hidden && picked;
  liquid = !!style && style[0] === "glass";

  // Glow takes the chosen color: white for Glass or Black, red if none.
  glowColor = null;
  if (glow) attempt("glow color", () => {
    const key = picked ? picked[0] : "";
    const rgba = key === "purple" || key === "blue" ? picked[1]
      : key ? [1, 1, 1, 1] : [1, 0.23, 0.19, 1];
    glowColor = cls("UIColor").colorWithRed_green_blue_alpha_(rgba[0], rgba[1], rgba[2], 1);
  });
  tint = null;
  if (style) attempt("color", () => {
    tint = cls("UIColor").colorWithRed_green_blue_alpha_(...style[1]);
  });
}

function makeGlass(frame) {
  const effect = cls("UIGlassEffect").effectWithStyle_(glassAlpha > 0.5 ? 1 : 0);
  const glass = cls("UIVisualEffectView").alloc().initWithEffect_(effect);
  glass.setCornerConfiguration_(cls("UICornerConfiguration").capsuleConfiguration());

  // A separate glass group, so the icon's glass doesn't cover the badge.
  const group = cls("UIVisualEffectView").alloc()
    .initWithEffect_(cls("UIGlassContainerEffect").alloc().init());
  group.setTag_(GLASS_TAG);

  for (const view of [group, glass]) {
    view.setFrame_(frame);
    view.setAutoresizingMask_(18); // flexible width and height
    view.setUserInteractionEnabled_(false);
  }
  attempt("glass alpha", () => glass.setAlpha_(0.35 + glassAlpha * 0.65));
  group.contentView().addSubview_(glass);
  return group;
}

function removeGlass(badge) {
  const old = badge.viewWithTag_(GLASS_TAG);
  if (old) old.removeFromSuperview();
}

function updateGlass(badge) {
  if (!liquid) return removeGlass(badge);
  const old = badge.viewWithTag_(GLASS_TAG);
  if (old) old.setFrame_(badge.bounds());
  else badge.insertSubview_atIndex_(makeGlass(badge.bounds()), 0);
}

// zPosition only orders siblings, so also raise every wrapper
// between the badge and its icon view.
function raise(badge) {
  const iconClass = cls("SBIconView");
  const chain = [];
  let view = badge;
  let found = false;
  for (let i = 0; i < 4 && view && view.superview(); i++) {
    chain.push(view);
    view = view.superview();
    if (view.isKindOfClass_(iconClass)) {
      found = true;
      break;
    }
  }
  for (const item of found ? chain : [badge]) {
    item.layer().setZPosition_(999);
    if (item.superview()) item.superview().bringSubviewToFront_(item);
  }
}

function iconViewOf(badge) {
  const iconClass = cls("SBIconView");
  let view = badge.superview();
  for (let i = 0; i < 4 && view; i++) {
    if (view.isKindOfClass_(iconClass)) return view;
    view = view.superview();
  }
  return null;
}

const ICON_COLORS={"net.whatsapp.WhatsApp":[0.15,0.85,0.35],"com.google.Gmail":[0.95,0.25,0.2],"com.apple.MobileSMS":[0.2,0.85,0.3],"com.apple.mobilephone":[0.2,0.85,0.3],"com.burbn.instagram":[0.9,0.3,0.6],"com.facebook.Facebook":[0.15,0.4,0.95],"com.google.ios.youtube":[1,0.15,0.15],"com.atebits.Tweetie2":[0.4,0.7,1],"com.apple.Music":[1,0.2,0.35],"com.apple.AppStore":[0.15,0.55,1],"com.apple.Preferences":[0.65,0.65,0.7],"com.apple.mobilesafari":[0.15,0.6,1],"com.linkedin.LinkedIn":[0.1,0.45,0.85],"ph.telegra.Telegraph":[0.2,0.65,0.95],"com.toyopagroup.picaboo":[1,0.85,0.1]};
function iconColor(icon){
 try{
  const bid=icon.icon().applicationBundleID();
  const rgb=ICON_COLORS[bid];
  if(rgb) return cls("UIColor").colorWithRed_green_blue_alpha_(rgb[0],rgb[1],rgb[2],1);
 }catch(e){}
 return glowColor;
}
function removeGlow(icon) {
  const old = icon && icon.viewWithTag_(GLOW_TAG);
  if (old) old.removeFromSuperview();
}

function updateGlow(badge) {
  const icon = iconViewOf(badge);
  if (!icon) return;
  if (!glow) return removeGlow(icon);

  // The badge's parent is the size of the icon picture, without the label.
  const f = badge.superview().frame(); const frame = {x:f.x-3,y:f.y-3,width:f.width+6,height:f.height+6};
  const old = icon.viewWithTag_(GLOW_TAG);
  if (old) { old.setFrame_(frame); icon.bringSubviewToFront_(old); return; }

  const ring = cls("UIView").alloc().initWithFrame_(frame);
  ring.setTag_(GLOW_TAG);
  ring.setUserInteractionEnabled_(false);
  const layer = ring.layer();
  const color = iconColor(icon).CGColor();
  layer.setCornerRadius_(18); // matches a 64 pt icon
  layer.setBorderWidth_(2.5);
  layer.setBorderColor_(color);
  layer.setShadowColor_(color);
  layer.setShadowOpacity_(1);
  layer.setShadowRadius_(10);
  icon.addSubview_(ring);
}

function applyScale(badge) {
  badge.setValue_forKeyPath_(tint ? SCALE : 1, "layer.transform.scale");
}

// Each step is guarded, so one failure can't block the others.
function styleBadge(badge) {
  attempt("hide", () => {
    if (hidden) badge.setAlpha_(0);
    else if (didHide) badge.setAlpha_(1);
  });
  attempt("raise", () => raise(badge));
  attempt("glow", () => updateGlow(badge));
  attempt("glass", () => updateGlass(badge));
  attempt("tint", () => badge.setOverrideBadgeBackgroundColor_(tint));
  attempt("scale", () => applyScale(badge));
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
  attempt("pop", () => {
    const size = tint ? SCALE : 1;
    const layer = badge.layer();
    addSpring(layer, "transform.scale", size * 0.4, size, 14, 0.45);
    addSpring(layer, "transform.rotation.z", 0.35, 0, 8, 0.7); // radians
  });
}

function refresh() {
  readSettings();
  for (const badge of views(BADGE)) {
    attempt("reset", () => removeGlass(badge)); // rebuild with new settings
    attempt("reset glow", () => removeGlow(iconViewOf(badge)));
    styleBadge(badge);
  }
  didHide = hidden;
}

// Keep SpringBoard from undoing the style.
hook(BADGE, "setAlpha:", (self, orig, alpha) => orig(hidden ? 0 : alpha));
hook(BADGE, "setOverrideBadgeBackgroundColor:", (self, orig, color) => orig(tint || color));
hook(BADGE, "layoutSubviews", (self, orig) => {
  orig();
  if (glow) attempt("glow", () => updateGlow(self));
  if (!tint) return;
  attempt("raise", () => raise(self));
  // SpringBoard can reset the size, so apply it now and after its update.
  attempt("scale", () => applyScale(self));
  after(0, () => attempt("scale", () => applyScale(self)));
});

// Notifications cleared: take the glow away with the badge.
hook(BADGE, "willMoveToSuperview:", (self, orig, parent) => {
  if (!parent) attempt("glow off", () => removeGlow(iconViewOf(self)));
  orig(parent);
});

// Style badges that appear later.
hook(BADGE, "didMoveToWindow", (self, orig) => {
  orig();
  if (hidden || tint || bounce || glow) after(0, () => {
    if (!self.window()) return;
    styleBadge(self);
    if (bounce) playPop(self);
  });
});

hook(BADGE, "_configureForText:highlighted:", (self, orig, text, hl) => {
  orig(text, hl);
  if (glow || tint || bounce) after(0, () => { styleBadge(self); if (bounce) playPop(self); });
});
onPrefs(refresh);
onSwitch(on => {
  enabled = on;
  refresh();
});
refresh();
