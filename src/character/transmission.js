import { Quaternion, Vector3 } from 'three';

// Solve shoulder and elbow in the character's space so the hand still meets
// the moving head while the Float clip is playing underneath.
export function transmissionPose(model, actor) {
  const bones = new Map();
  model.traverse(b => { if (b.isBone) bones.set(b.name.replaceAll('.', ''), b); });
  const bone = name => bones.get(name.replaceAll('.', ''));
  const position = b => b.getWorldPosition(new Vector3());
  const upper = bone('upper_arm.R'), elbow = bone('forearm.R'), hand = bone('hand.R');
  const index = bone('index.03.R'), middle = bone('middle.03.R'), head = bone('head');
  if (![upper, elbow, hand, index, middle, head].every(Boolean)) return;
  const fingers = ['ring','pinky'].flatMap(name => [1,2,3].map(i => bone(name+'.0'+i+'.R'))).filter(Boolean);
  const controlled = [upper, elbow, hand, ...fingers];
  const saved = controlled.map(b => b.quaternion.clone());
  const worldQ = b => b.getWorldQuaternion(new Quaternion());
  function aim(b, tip, target) {
    const from = tip.sub(position(b)).normalize();
    const to = target.clone().sub(position(b)).normalize();
    const next = new Quaternion().setFromUnitVectors(from,to).multiply(worldQ(b));
    b.quaternion.copy(worldQ(b.parent).invert().multiply(next));
  }
  let applied = false;
  return {
    restore() {
      if (applied) controlled.forEach((b,i)=>b.quaternion.copy(saved[i]));
      applied = false;
    },
    apply(weight) {
      controlled.forEach((b,i)=>saved[i].copy(b.quaternion));
      const basis = worldQ(actor);
      const offset = (x,y,z) => new Vector3(x,y,z).applyQuaternion(basis);
      const temple = position(head).add(offset(-.053,.157,.075));
      const tip = () => position(index).lerp(position(middle),.5);
      const direction = offset(.86,.43,-.27).normalize();
      const wrist = temple.clone().addScaledVector(direction,-(position(hand).distanceTo(tip())+.018));
      const shoulder = position(upper);
      const axis = wrist.clone().sub(shoulder);
      const a = shoulder.distanceTo(position(elbow)), b = position(elbow).distanceTo(position(hand));
      const d = Math.min(axis.length(),a+b-.0001); axis.normalize();
      const along = (a*a-b*b+d*d)/(2*d);
      const pole = offset(-1,-.38,.75);
      pole.addScaledVector(axis,-pole.dot(axis)).normalize();
      const joint = shoulder.clone().addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
      aim(upper,position(elbow),joint);
      aim(elbow,position(hand),wrist);
      aim(hand,tip(),position(hand).add(direction));
      fingers.forEach(b=>b.rotateX(-.83));
      controlled.forEach((b,i)=>b.quaternion.slerp(saved[i],1-weight));
      applied = true;
    }
  };
}
