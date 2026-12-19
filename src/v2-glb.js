/* Local GLB 2.0 static geometry reader. No URL loading, input execution, or textures. */
(function(root){
  "use strict";
  const LIMIT_BYTES=40*1024*1024,LIMIT_TRIANGLES=30000;
  const MAX_NODES=4096,MAX_DEPTH=96;
  const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
  const glbMagic=0x46546c67,jsonChunk=0x4e4f534a,binChunk=0x004e4942;
  const bad=(reason)=>{throw new Error("GLB: "+reason);};
  const whole=(value,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
  const vector=(value,len)=>Array.isArray(value)&&value.length===len&&value.every(n=>Number.isFinite(n)&&Math.abs(n)<=1e9);
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
  function unwrap(buffer) {
    if(Object.prototype.toString.call(buffer)!=="[object ArrayBuffer]")bad("choose a standalone binary .glb file.");
    if(buffer.byteLength>LIMIT_BYTES)bad("file is larger than 40 MiB.");
    if(buffer.byteLength<28)bad("file is too short.");
    const view=new DataView(buffer);
    if(view.getUint32(0,true)!==glbMagic||view.getUint32(4,true)!==2||view.getUint32(8,true)!==buffer.byteLength)
      bad("invalid binary glTF 2.0 header or file length.");
    let json=null,bin=null,pos=12,chunks=0;
    while(pos<buffer.byteLength){
      if(pos+8>buffer.byteLength)bad("truncated chunk header.");
      const size=view.getUint32(pos,true),type=view.getUint32(pos+4,true);
      const start=pos+8,end=start+size;
      if(!size||size%4||end>buffer.byteLength)bad("invalid chunk length or alignment.");
      if(++chunks>2)bad("extra binary chunks are not supported.");
      if(chunks===1&&type!==jsonChunk)bad("JSON must be the first chunk.");
      if(type===jsonChunk&&chunks===1){
        if(size>8*1024*1024)bad("scene metadata is larger than 8 MiB.");
        try{json=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(new Uint8Array(buffer,start,size)));}
        catch{bad("invalid UTF-8 or JSON chunk.");}
      }else if(type===binChunk&&chunks===2){bin=new DataView(buffer,start,size);}
      else bad("unsupported or duplicate chunk.");
      pos=end;
    }
    if(!json||typeof json!=="object"||Array.isArray(json)||!bin||json.asset?.version!=="2.0")
      bad("a self-contained glTF 2.0 JSON and BIN chunk are required.");
    return {json,bin};
  }
  function multiply(a,b){
    const out=Array(16);
    for(let c=0;c<4;c++)for(let r=0;r<4;r++)out[c*4+r]=a[r]*b[c*4]+a[r+4]*b[c*4+1]+a[r+8]*b[c*4+2]+a[r+12]*b[c*4+3];
    return out;
  }
  function transform(node){
    if(node.matrix!==undefined){
      if(node.translation!==undefined||node.rotation!==undefined||node.scale!==undefined||!vector(node.matrix,16)||
        Math.abs(node.matrix[3])+Math.abs(node.matrix[7])+Math.abs(node.matrix[11])+Math.abs(node.matrix[15]-1)>1e-7)
        bad("invalid node affine matrix.");
      return node.matrix;
    }
    const t=node.translation??[0,0,0],q=node.rotation??[0,0,0,1],s=node.scale??[1,1,1];
    if(!vector(t,3)||!vector(q,4)||!vector(s,3))bad("invalid node TRS transform.");
    const len=Math.hypot(...q);
    if(!(len>1e-8)||Math.abs(len-1)>.02)bad("invalid node quaternion.");
    const [x,y,z,w]=q.map(n=>n/len), xx=x*x, yy=y*y, zz=z*z, xy=x*y,xz=x*z,yz=y*z,wx=w*x,wy=w*y,wz=w*z;
    return [(1-2*(yy+zz))*s[0],(2*(xy+wz))*s[0],(2*(xz-wy))*s[0],0,
      (2*(xy-wz))*s[1],(1-2*(xx+zz))*s[1],(2*(yz+wx))*s[1],0,
      (2*(xz+wy))*s[2],(2*(yz-wx))*s[2],(1-2*(xx+yy))*s[2],0,t[0],t[1],t[2],1];
  }
  function point(matrix,x,y,z){
    const p=[matrix[0]*x+matrix[4]*y+matrix[8]*z+matrix[12],
      matrix[1]*x+matrix[5]*y+matrix[9]*z+matrix[13],
      matrix[2]*x+matrix[6]*y+matrix[10]*z+matrix[14]];
    if(![x,y,z].every(Number.isFinite)||!vector(p,3))bad("position is non-finite or outside the supported coordinate range.");
    return p;
  }
  function parse(buffer,options={}){
    const {json:j,bin}=unwrap(buffer);
    const warnings=[];
    const supported=new Set(["KHR_materials_unlit","KHR_texture_transform"]);
    const asList=(value,label,max)=>{
      if(value===undefined)return [];
      if(!Array.isArray(value)||value.length>max)bad("invalid or oversized "+label+" table.");
      return value;
    };
    const buffers=asList(j.buffers,"buffers",1),views=asList(j.bufferViews,"buffer views",12000),
      accessors=asList(j.accessors,"accessors",16000),meshes=asList(j.meshes,"meshes",MAX_NODES),
      nodes=asList(j.nodes,"nodes",MAX_NODES),scenes=asList(j.scenes,"scenes",256),
      materials=asList(j.materials,"materials",4096),images=asList(j.images,"images",4096),
      textures=asList(j.textures,"textures",4096),skins=asList(j.skins,"skins",4096),animations=asList(j.animations,"animations",4096),
      required=asList(j.extensionsRequired,"required extensions",256),used=asList(j.extensionsUsed,"used extensions",256);
    if(required.some(e=>typeof e!=="string"||!supported.has(e)))bad("requires an unsupported extension: "+String(required.find(e=>!supported.has(e))).slice(0,100)+".");
    if(used.some(e=>/draco|meshopt|quantization/i.test(String(e))))bad("compressed or quantized geometry is not supported.");
    if(buffers.length!==1||!buffers[0]||buffers[0].uri!==undefined||!whole(buffers[0].byteLength,1,bin.byteLength)||bin.byteLength-buffers[0].byteLength>3)
      bad("only one embedded BIN buffer is supported; no external or data URI buffers.");
    if(images.some(im=>!im||im.uri!==undefined))bad("URI images are unsupported; choose a GLB with embedded images.");
    if(images.length||textures.length)warnings.push("Embedded images and textures are not used in the static preview; materials use their flat base colors.");
    if(skins.length)warnings.push("Skinning is not evaluated; skinned meshes are shown in static source vertex pose.");
    if(animations.length)warnings.push("Embedded animations are not played.");
    if(used.some(e=>!supported.has(e)))warnings.push("Optional glTF extensions are not rendered by the static preview.");
    if(materials.some(m=>m?.alphaMode==="BLEND"||m?.alphaMode==="MASK"||m?.pbrMetallicRoughness?.baseColorFactor?.[3]<1))
      warnings.push("Transparency and alpha cutouts are rendered as opaque flat surfaces.");
    for(const v of views){
      if(!v||v.buffer!==0||!whole(v.byteOffset??0,0,buffers[0].byteLength)||!whole(v.byteLength,1,buffers[0].byteLength)||
         (v.byteOffset??0)+v.byteLength>buffers[0].byteLength||v.extensions?.EXT_meshopt_compression)
        bad("buffer view exceeds the embedded BIN buffer or is compressed.");
      if(v.byteStride!==undefined&&(!whole(v.byteStride,4,252)||v.byteStride%4))bad("invalid vertex stride.");
    }
    if(!nodes.length||!scenes.length||!meshes.length)bad("scene contains no mesh nodes.");
    const sceneIndex=j.scene??0;
    if(!whole(sceneIndex,0,scenes.length-1)||!Array.isArray(scenes[sceneIndex]?.nodes))bad("the default scene is invalid.");
    const info=(index,position)=>{
      if(!whole(index,0,accessors.length-1))bad("invalid mesh accessor index.");
      const a=accessors[index];
      if(!a||a.sparse!==undefined||a.normalized===true||!whole(a.bufferView,0,views.length-1)||!whole(a.count,1,LIMIT_TRIANGLES*3))
        bad("sparse, empty, or oversized mesh accessor is not supported.");
      const b=views[a.bufferView],components=position?3:1;
      const component=position?a.componentType===5126?4:0:({5121:1,5123:2,5125:4})[a.componentType]||0;
      if(!component||a.type!==(position?"VEC3":"SCALAR")||(!position&&b.byteStride!==undefined))
        bad(position?"POSITION must use uncompressed FLOAT VEC3.":"indices must be unsigned scalar values.");
      const stride=b.byteStride??component*components, offset=a.byteOffset??0, start=(b.byteOffset??0)+offset;
      if(!whole(offset,0,b.byteLength)||offset%component||start%component||stride<component*components||stride%component||
        offset+(a.count-1)*stride+component*components>b.byteLength)
        bad("mesh accessor points outside its buffer view or is misaligned.");
      return {count:a.count,start,stride,component};
    };
    const indexAt=(d,k)=>{
      const offset=d.start+k*d.stride;
      return d.component===1?bin.getUint8(offset):d.component===2?bin.getUint16(offset,true):bin.getUint32(offset,true);
    };
    const triangles=[],min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    const visitState=new Uint8Array(nodes.length);
    let morph=false,visits=0;
    const emitMesh=(meshIndex,matrix)=>{
      if(!whole(meshIndex,0,meshes.length-1))bad("node points to a nonexistent mesh.");
      const mesh=meshes[meshIndex];
      if(!mesh||!Array.isArray(mesh.primitives)||!mesh.primitives.length||mesh.primitives.length>1024)
        bad("invalid or oversized primitive list.");
      for(const primitive of mesh.primitives){
        if(!primitive||primitive.extensions?.KHR_draco_mesh_compression||
          primitive.extensions?.EXT_meshopt_compression||(primitive.mode??4)!==4)
          bad("only uncompressed triangle-list mesh primitives are supported.");
        if(primitive.targets?.length)morph=true;
        const vertices=info(primitive.attributes?.POSITION,true);
        const indices=primitive.indices!==undefined?info(primitive.indices,false):null;
        const n=indices?.count??vertices.count;
        if(n%3||n<3)bad("triangle indices must come in groups of three.");
        if(triangles.length+n/3>LIMIT_TRIANGLES)bad("the selected scene exceeds 30,000 triangles.");
        if(primitive.material!==undefined&&!whole(primitive.material,0,materials.length-1))bad("invalid material index.");
        const base=materials[primitive.material]?.pbrMetallicRoughness?.baseColorFactor??[.76,.77,.80,1];
        if(!vector(base,4)||base.some(n=>n<0||n>1))bad("invalid material baseColorFactor.");
        const color=base.slice(0,3);
        const positionCache=new Map();
        const pAt=(i)=>{
          if(!whole(i,0,vertices.count-1))bad("triangle index points outside POSITION.");
          let p=positionCache.get(i);
          if(!p){
            const off=vertices.start+i*vertices.stride;
            p=point(matrix,bin.getFloat32(off,true),bin.getFloat32(off+4,true),bin.getFloat32(off+8,true));
            for(let axis=0;axis<3;axis++){min[axis]=Math.min(min[axis],p[axis]);max[axis]=Math.max(max[axis],p[axis]);}
            positionCache.set(i,p);
          }
          return p;
        };
        const reverse=matrix[0]*(matrix[5]*matrix[10]-matrix[9]*matrix[6])-matrix[4]*(matrix[1]*matrix[10]-matrix[9]*matrix[2])+matrix[8]*(matrix[1]*matrix[6]-matrix[5]*matrix[2])<0;
        for(let k=0;k<n;k+=3){
          const a=pAt(indices?indexAt(indices,k):k),b=pAt(indices?indexAt(indices,k+1):k+1),c=pAt(indices?indexAt(indices,k+2):k+2);
          triangles.push({points:reverse?[a,c,b]:[a,b,c],color});
        }
      }
    };
    const visit=(i,parent,depth)=>{
      if(!whole(i,0,nodes.length-1)||!nodes[i]||typeof nodes[i]!=="object"||Array.isArray(nodes[i]))
        bad("scene points to an invalid node.");
      if(visitState[i]||depth>MAX_DEPTH||++visits>MAX_NODES)bad("scene graph is cyclic, reused, or too deep.");
      visitState[i]=1;
      const node=nodes[i];
      if(node.extensions?.EXT_mesh_gpu_instancing)bad("GPU-instanced geometry is not supported.");
      if(node.children!==undefined&&(!Array.isArray(node.children)||node.children.length>MAX_NODES))
        bad("invalid or oversized node child list.");
      const matrix=multiply(parent,transform(node));
      if(!vector(matrix,16))bad("node transform overflows the supported coordinate range.");
      if(node.mesh!==undefined)emitMesh(node.mesh,matrix);
      for(const child of node.children??[])visit(child,matrix,depth+1);
      visitState[i]=2;
    };
    const rootNames=options.rootNames?new Set(options.rootNames):null;
    for(const node of scenes[sceneIndex].nodes){if(!rootNames||rootNames.has(nodes[node]?.name))visit(node,identity,0);}
    if(!triangles.length)bad("selected scene contains no supported triangle meshes.");
    if(morph)warnings.push("Morph targets are not applied; only base geometry is previewed.");
    const label=typeof scenes[sceneIndex]?.name==="string"?scenes[sceneIndex].name.replace(/[\u0000-\u001f\u007f]/g,"").trim().slice(0,80):"";
    return {triangles,bounds:{min,max},label:label||"Imported 3D asset",warnings,triangleCount:triangles.length};
  }
  root.motionCastV2GLB=Object.freeze({parse,limits:Object.freeze({bytes:LIMIT_BYTES,triangles:LIMIT_TRIANGLES})});
  if(typeof module==="object"&&module.exports)module.exports=root.motionCastV2GLB;
})(typeof window==="object"?window:globalThis);
