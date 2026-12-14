import { MathUtils, Vector3, Quaternion, Euler } from 'three';

// Pose offsets from Blickflug.js, layered over the living Schweben skeleton.
export function flightRig(model) {
  const bones = new Map(), saved = new Map();
  model.traverse(b => {
    if (b.isBone) bones.set((b.userData.name || b.name).replace(/[^a-zA-Z0-9]/g,''), b);
  });
  const x = new Vector3(1,0,0), y = new Vector3(0,1,0), z = new Vector3(0,0,1);
  const localAxis = new Vector3(), parent = new Quaternion();
  const ease = (a,b,t) => MathUtils.smootherstep(t,a,b);
  function offset(name, axis, degrees, world = false) {
    const bone = bones.get(name);
    if (!bone) return;
    if (!saved.has(bone)) saved.set(bone,bone.quaternion.clone());
    if (world) {
      localAxis.copy(axis).applyQuaternion(bone.parent.getWorldQuaternion(parent).invert());
      bone.rotateOnWorldAxis(localAxis, MathUtils.degToRad(degrees));
    } else bone.rotateOnAxis(axis, MathUtils.degToRad(degrees));
  }
  return {
    restore() {
      for (const [bone,q] of saved) bone.quaternion.copy(q);
      saved.clear();
    },
    apply(actor, flight) {
      const {t, dx, dy, arc, turn, offset: origin} = flight;
      const dir = dx < 0 ? -1 : 1;
      const look = ease(0,.1,t)*(1-ease(.15,.42,t));
      const body = ease(.09,.42,t)*(1-ease(.62,.95,t));
      const path = ease(.16,.84,t);
      const vertical = -dy - arc*Math.PI*Math.cos(Math.PI*path);
      const depth = -Math.max(30,Math.hypot(dx,dy)*.65);
      const yaw = Math.atan2(dx,depth);
      const pitch = Math.PI/2-Math.atan2(vertical, Math.hypot(dx,depth));
      const heading = new Quaternion().setFromEuler(new Euler(pitch,yaw,-dir*.16*Math.sin(Math.PI*path),'YXZ'));
      actor.quaternion.copy(turn).slerp(heading,body);
      actor.quaternion.slerp(new Quaternion(),ease(.65,.96,t));
      const pivot = new Vector3(0,1.08,0);
      actor.position.copy(pivot).applyQuaternion(turn).sub(pivot.clone().applyQuaternion(actor.quaternion)).add(origin);
      offset('neck',y,dir*16*look,true); offset('head',y,dir*27*look,true);
      offset('chest',y,dir*5*look,true);
      const brake = ease(.50,.68,t)*(1-ease(.72,.93,t));
      offset('chest',x,8*body-12*brake); offset('head',x,-17*body);
      for (const [side,sign] of [['L',1],['R',-1]]) {
        offset('upperarm'+side,x,(11+dir*sign*23)*body-9*brake);
        offset('upperarm'+side,z,sign*(6*body+9*brake));
        offset('forearm'+side,x,-(14+dir*sign*5)*body);
        offset('shin'+side,x,(24+dir*sign*7)*body+8*brake);
      }
    }
  };
}
