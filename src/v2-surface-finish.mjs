/* Bounded, local furniture-detail map extraction for Material Lab. */
const lower=(n,a,b,fallback)=>Number.isFinite(n)?Math.max(a,Math.min(b,n)):fallback;
export const finishProfiles=Object.freeze({
  none:{label:"No texture",color:0x98918a,roughness:.64,bump:0,detail:0},
  wood:{label:"Wood",color:0x9d6742,roughness:.50,bump:.026,detail:.35},
  fabric:{label:"Fabric",color:0x6c788c,roughness:.94,bump:.028,detail:.35},
  leather:{label:"Leather",color:0x875139,roughness:.54,bump:.020,detail:.30},
  plaster:{label:"Plaster",color:0xbfb3a1,roughness:.88,bump:.013,detail:.12},
  concrete:{label:"Concrete",color:0x8d9397,roughness:.82,bump:.037,detail:.42},
});
const atlasChannels=Object.freeze({r:0,g:1,b:2,a:3});

// Pull the same shipped grain channel as the scene texture. These are reduced
// grayscale detail rasters, not author-supplied PBR normal/roughness maps.
export function surfaceFinishTile(material,atlas,contrast=1) {
  const spec=Object.hasOwn(finishProfiles,material)?finishProfiles[material]:null;
  if(!spec||material==="none")return null;
  const key=material==="concrete"?"plaster":material;
  const channel=atlasChannels[atlas?.channels?.[key]];
  const size=atlas?.size,pixels=atlas?.pixels;
  if(!Number.isInteger(channel)||![64,128,256,512].includes(size)||
    !(pixels instanceof Uint8Array)||pixels.length!==size*size*4)return null;
  const data=new Uint8Array(pixels.length),height=new Uint8Array(pixels.length);
  const strength=spec.detail*lower(contrast,0,2,1);
  for(let i=0;i<pixels.length;i+=4) {
    const v=pixels[i+channel];
    // Near-white multiplicative map keeps the preview's base material tint.
    const detail=Math.min(255,Math.round(224+(v-127.5)*strength));
    data.fill(detail,i,i+3);data[i+3]=255;
    height.fill(v,i,i+3);height[i+3]=255;
  }
  return {size,data,height};
}

