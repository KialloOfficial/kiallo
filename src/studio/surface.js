import { textile } from './textile.js';

// A18.1 stage lighting. The downloadable VRM retains the original PBR materials.
export function surface(avatar, dress) {
  const TYPES = {
    Skin: 1,
    Ears: 1,
    Loops: 2,
    Crown: 2,
    Veil: 2,
    Locks: 2,
    Train: 2,
    Eyes: 3,
    Lashes: 3,
    Bodice: 4,
    Edging: 5,
    Halter: 4,
    Bow: 4,
    Tails: 4,
    Cuff: 4,
    Prism: 7,
    Iris: 6,
    Soles: 4,
    Heels: 4,
    Star: 5,
    Pearls: 5,
    Nails: 1,
  };
  avatar.traverse((m) => {
    if (!m.isMesh) return;
    if (m.isSkinnedMesh) m.frustumCulled = false;
    const group = m.userData.group,
      id = TYPES[group] || 0;
    const rear = group === 'Train' || group === 'Loops';
    if (rear) m.material = m.material.clone();
    const mat = m.material;
    mat.toneMapped = false;
    mat.customProgramCacheKey = () => '' + id + rear;
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
       vec3 n9=normalize(normal);
       float key9=smoothstep(-.48,.81,dot(n9,normalize(vec3(-.54,.81,.72))));
       float edge9=pow(1.-max(0.,n9.z),3.);
       float hl9=pow(max(0.,dot(n9,normalize(vec3(-.3,.57,.84)))),38.);
       float bl9=max(0.,dot(n9,normalize(vec3(.53,.5,-.52))));
       vec3 col9=diffuseColor.rgb;
       vec3 lit9=col9*mix(vec3(.52,.5,.71),vec3(1.12,1.1,1.13),key9)+hl9*.045+vec3(.14,.16,.23)*edge9*bl9;
       const int mode9=${id};
       if(mode9==1)lit9=col9*mix(vec3(.709,.58,.656),vec3(1.04,1.015,1.),key9)+.018*hl9;
       if(mode9==2)lit9=col9*mix(vec3(.41,.37,.62),vec3(1.09,1.12,1.19),key9)+vec3(.14,.33,.8)*(hl9*.46+edge9*bl9*.72)+vec3(.06,.06,.12)*edge9;
       if(mode9==3)lit9=col9*(.79+.2*key9);
       if(mode9==4)lit9=col9*mix(vec3(.47,.46,.68),vec3(1.13,1.13,1.19),key9)+vec3(.072,.07,.11)*(hl9*.38+edge9*(.3+bl9));
       if(mode9==5)lit9+=vec3(.38)*hl9;
       outgoingLight=lit9;
       #include <opaque_fragment>
     `,
      );
      textile(shader, id, rear, dress);
    };
  });
}
