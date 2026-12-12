const { GRAPH_CLUSTER_COLORS, TAU, spot } = require('./drawing');

// 一组轻量索引网格。与太极共用 GL 上下文、相机和 860 单位焦距。
const INK_VERTEX = `
precision highp float;
attribute vec3 position, normal;
attribute vec4 paint;
attribute vec2 motion;
uniform vec4 frame, place, pose;
uniform float sceneScale;
uniform float clock;
varying vec3 vN, vP;
varying vec4 vColor;
mat2 turn(float a) { float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
void main(){
  float t=clock;
  vec3 p=position,n=normal;
  if (motion.x==3.) {
    float z=clamp((24.-p.x)*.016,0.,1.);
    float f=t*4.0+pose.w-z*3.9;
    p.y+=sin(f)*15.*z*z;
    n.xy=turn(-.28*z*sin(f))*n.xy;
  }
  p*=place.w;
  p.yz=turn(pose.x)*p.yz; n.yz=turn(pose.x)*n.yz;
  p.xz=turn(pose.y)*p.xz; n.xz=turn(pose.y)*n.xz;
  p.xy=turn(pose.z)*p.xy; n.xy=turn(pose.z)*n.xy;
  p+=place.xyz;
  vN=n; vP=position;
  vColor=paint;
  float depth=1.-p.z/860.;
  vec2 px=frame.zw*depth+p.xy*sceneScale;
  gl_Position=vec4((2.*px/frame.xy-depth)*vec2(1.,-1.),.94*depth-.64,depth);
}`;

const INK_FRAGMENT = `
precision highp float;
varying vec3 vN,vP;
varying vec4 vColor;
void main(){
  vec3 n=normalize(vN);
  if(n.z<0.)n=-n;
  vec3 light=normalize(vec3(-.48,-.82,.56));
  float key=max(0.,dot(light,n));
  float rim=pow(1.-abs(n.z),2.2);
  float h=clamp(dot(n,normalize(vec3(-.47,-.63,1.75))),0.,1.);
  float m=vColor.w;
  vec3 c=vColor.rgb;
  float paper=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  float fleck=sin(.64*vP.x+.45*vP.y)*sin(.4*vP.y-.72*vP.z);
  vec3 col=c*(.69+.43*key)+.069*rim;
  if(m>1.5){
    float streak=sin(vP.y*.053+sin(vP.x*.032+vP.z*.011)*1.8);
    col=c*(.54+.51*key+.12*streak+.04*fleck)+vec3(.67,.89,.79)*(.138*rim+.36*pow(h,44.)+.064*pow(h,8.));
  }
  gl_FragColor=vec4(col+vec3(paper*.037),1.);
}`;

const mul3=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const add3=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const norm3=a=>mul3(a,1/(Math.hypot(...a)||1));
const cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const colour=(hex,m=0,k=1)=>{
  const i=parseInt(hex.slice(1),16);
  return [(i>>16)*k/255,((i>>8)&255)*k/255,(i&255)*k/255,m];
};
const LACQUER=colour('#17282c',2);

class Carving {
  constructor(gl){
    this.gl=gl;
    this.parts=[];
    this.data=[];
    this.indices=[];
    this.motion=[0,0];
  }
  flush(){
    if(!this.indices.length)return;
    const gl=this.gl;
    const upload=(type,values)=>{
      const buf=gl.createBuffer();
      gl.bindBuffer(type,buf);
      gl.bufferData(type,values,gl.STATIC_DRAW);
      return buf;
    };
    this.parts.push([upload(gl.ARRAY_BUFFER,new Float32Array(this.data)),
      upload(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(this.indices)),this.indices.length]);
    this.data=[]; this.indices=[];
  }
  // 规则曲面共用相邻顶点。分段上传，兼容 WebGL 1 的 16 位索引。
  patch(rows,cols,sample) {
    if(this.data.length/12+(rows+1)*(cols+1)>65535)this.flush();
    for(let j=0;j<=rows;j++){
      for(let i=0;i<=cols;i++){
        const [p,n,c]=sample(j/rows,i/cols,j,i);
        const ix=this.data.length/12;
        this.data.push(...p,...n,...c,...this.motion);
        if(i && j)this.indices.push(ix-cols-2,ix-cols-1,ix,ix-cols-2,ix,ix-1);
      }
    }
  }
  ball(o,r,c,steps=12) {
    this.patch(Math.ceil(steps*.6),steps,(u,v)=>{
      const b=Math.PI*(u-.5),a=TAU*v;
      const n=[Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b)];
      return [add3(o,n.map((x,i)=>x*r[i])),norm3(n.map((x,i)=>x/r[i])),c];
    });
  }
  tube(path,r,color,steps=12,sides=7){
    let point,normal,bitangent,rad;
    this.patch(steps,sides,(u,v,j,i)=>{
      if(!i){
        point=path(u);
        const tangent=norm3(add3(path(Math.min(1,u+.001)),mul3(path(Math.max(0,u-.001)),-1)));
        normal=norm3(cross3(tangent,bitangent|| (Math.abs(tangent[2])>.92?[0,1,0]:[0,0,1])));
        bitangent=norm3(cross3(normal,tangent));
        rad=typeof r==='number'?r:r(u);
      }
      const n=add3(mul3(normal,Math.cos(TAU*v)),mul3(bitangent,Math.sin(TAU*v)));
      return [add3(point,mul3(n,rad)),n,typeof color==='function'?color(u,v):color];
    });
  }
}

function makeCarp(m,tone) {
  const black=tone==='ink', green=tone==='celadon';
  const scales=colour(green?'#60c5b3':black?'#27413e':'#f5faf6',green?2:0);
  const fin=colour(green?'#227e77':black?'#264747':'#d7e8df');
  const stripe=colour(green?'#227e77':black?'#111917':'#df4527');
  const pearl=colour(green?'#ace5d6':black?'#86a59c':'#fffff4',2);
  m.motion=[3,0];
  const width=u=>8.6*Math.pow(Math.max(.0001,Math.sin(Math.PI*u)),.53)*(1.24-.62*u)+1.0*u;
  m.patch(28,16,(u,v,j,i)=>{
    const r=width(u), a=TAU*v,y=Math.sin(a),z=Math.cos(a);
    const n=norm3([(width(u+.0005)-width(u-.0005))/.06,y,z*.9]);
    const contrast=Math.sin(u*23+1.6*y)+.34*Math.cos(u*56-y*6);
    const c=(z>.15 && (contrast>.83 || (u<.22&&u>.09&&Math.abs(y)<.52)))?stripe:
      j%3===0 && i%2===0 && u>.2?pearl:scales;
    return [[29-u*55,y*r,z*r*1.045],n,c];
  });
  for(const s of [-1,1]){
    m.ball([21,s*5.45,3.7],[1.65,1.5,1.55],pearl,8);
    m.ball([21.3,s*5.56,4.4],[1.22,1.2,1.2],LACQUER,8);
    m.tube(u=>[27+3*u,s*(2.5+3*u*u),.3+1.6*u],u=>.37-.24*u,pearl,5,4);
    // 逐根尾鳍和胸鳍沿游动方向反向舒展，弯曲相位比鱼头滞后。
    for(const tail of [false,true]){
      m.patch(8,8,(u,v,j,i)=>{
        const x=tail?-22-u*(13+13*Math.sin(v*2.4)):12-u*(12+8*v);
        const y=s*(tail?(1+u*(12*v-1)):(6+u*(11-9*v)+2*Math.sin(u*Math.PI)));
        return [[x,y,(tail?0:-1.45)+1.2*Math.sin(u*Math.PI)+.28*(i%2)],[0,.25*Math.sin(v*8),1],i%4===0||u>.96?pearl:fin];
      });
    }
  }
  m.tube(u=>[10-u*26,0,width((19+u*26)/55)+.95*Math.sin(u*Math.PI)],u=>.82*Math.sin(u*Math.PI),pearl,14,4);
}

class InkStage {
  constructor(gl){
    this.gl=gl;
    this.shapes=new Map();
    const program=this.program=gl.createProgram();
    for(const [type,code] of [[gl.VERTEX_SHADER,INK_VERTEX],[gl.FRAGMENT_SHADER,INK_FRAGMENT]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,code); gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
    this.attributes=['position','normal','paint','motion'].map(key=>gl.getAttribLocation(program,key));
    this.u={};
    for(const key of ['frame','sceneScale','clock','place','pose'])this.u[key]=gl.getUniformLocation(program,key);
  }
  form(name,build){
    if(!this.shapes.has(name)){
      const carving=new Carving(this.gl);
      build(carving);
      carving.flush();
      this.shapes.set(name,carving.parts);
    }
    return this.shapes.get(name);
  }
  draw(parts,x=0,y=0,z=0,size=1,roll=0,yaw=0,heading=0,phase=0){
    const {gl,u}=this;
    gl.uniform4f(u.place,x,y,z,size);
    gl.uniform4f(u.pose,roll,yaw,heading,phase);
    for(const [vb,ib,count] of parts){
      gl.bindBuffer(gl.ARRAY_BUFFER,vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);
      let offset=0;
      for(let i=0;i<4;i++){
        const width=[3,3,4,2][i], location=this.attributes[i];
        gl.vertexAttribPointer(location,width,gl.FLOAT,false,48,offset);
        offset+=width*4;
      }
      gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0);
    }
  }
  // 与星图共用锦鲤网格和摆尾着色器。两群沿外岸游，较小的鱼逆着内圈游动。
  swim(pond,t){
    const {gl,program,u}=this;
    const {w,h,ctx:water}=pond;
    const dpr=Math.min(2,window.devicePixelRatio||1);
    const width=Math.round(w*dpr),height=Math.round(h*dpr);
    if(gl.canvas.width!==width || gl.canvas.height!==height){
      gl.canvas.width=width;gl.canvas.height=height;
      gl.viewport(0,0,width,height);
    }
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    if(!pond.nodes.length)return;
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    for(const i of this.attributes)gl.enableVertexAttribArray(i);
    gl.uniform4f(u.frame,w,h,w/2,h/2);
    gl.uniform1f(u.sceneScale,1);
    const scale=Math.min(1.27,w/645,h/419);
    const reach=Math.min(w*.147,Math.max(24,(w*.445-101)/2));
    const school=['white','celadon','ink','celadon','white','ink','white','ink','celadon','white'];
    const sizes=[.82,.48,.36,.74,.53,.39,.38,.46,.34,.31];
    const tempo=.45;
    const airborne=.78;
    const splash=(p,age,strong)=>{
      if(age<0 || age>1.24) return;
      water.save();
      const r=(4+34*age)*scale;
      for(const m of [1,.68]){
        water.beginPath();
        water.ellipse(p.x,p.y,r*m,r*m*.35,0,0,TAU);
        water.strokeStyle='rgba(183,243,224,'+((1-age/1.24)**2*.69)+')';
        water.lineWidth=.85;water.stroke();
      }
      const k=age/.54;
      for(let j=0;j<(strong?13:7)&&k<1;j++){
        const a=j*2.39996;
        const x=p.x+Math.sin(a)*k*31*scale;
        const y=p.y+Math.cos(a)*k*7*scale-scale*(12+6*(j%4))*4*k*(1-k);
        spot(water,x,y,(1.18-.65*k)*scale,'rgba(208,253,238,'+(.86*(1-k*k))+')');
      }
      water.restore();
    };
    for(let i=0;i<school.length;i++){
      const outer=i<6,right=i>=3,rank=i%3;
      if((w<488 || h<330) && (outer && rank===2 || i===9))continue;
      const phase=outer?.48+[.81,0,-.65][rank]+(right?Math.PI:0):(i-6)*Math.PI/2+.71;
      const a=phase+t*(outer?tempo:-.296);
      const path=angle=>{
        if(!outer){
          const r=.816+.046*Math.sin(2*angle+i);
          return pond.project(r*Math.sin(angle),r*Math.cos(angle),1);
        }
        const dx=w*.063+reach*(1+Math.cos(angle))+(rank===2?8*scale:0);
        const dy=(rank===1?.021:rank===2?-.019:0)+.082*Math.sin(angle)+.017*Math.sin(2*angle+i);
        return {x:right?w-dx:dx,y:h*(.826+dy),k:1+dy*.93};
      };
      const p=path(a),q=path(a+(outer?.01:-.01));
      let heading=Math.atan2(q.y-p.y,q.x-p.x);
      let lift=0,roll=0;
      const size=sizes[i]*scale*p.k;
      if(t && outer && rank===1){
        // 同一处水面起、落，出水后的高度服从抛物线。两侧错开半个周期。
        const age=(((a-Math.PI/2+Math.PI)%TAU+TAU)%TAU-Math.PI)/tempo;
        const half=airborne/2;
        if(age>=-half && age<half+1.24){
          splash(path(Math.PI/2-half*tempo),age+half,false);
          splash(path(Math.PI/2+half*tempo),age-half,true);
        }
        if(Math.abs(age)<half){
          const v=age/half;
          const apex=36*scale;
          lift=apex*(1-v*v);
          const vy=(q.y-p.y)*tempo*100+2*apex*v/half;
          const vx=(q.x-p.x)*tempo*100;
          const pitch=Math.atan2(vy,vx);
          const blend=Math.min(1,(half-Math.abs(age))/.088);
          heading+=Math.atan2(Math.sin(pitch-heading),Math.cos(pitch-heading))*blend;
          roll=.90*(1-v*v);
          water.beginPath();water.ellipse(p.x,p.y,24*size,6*size,0,0,TAU);
          water.fillStyle='#031b1c68';water.fill();
        }
      }
      const z=18*Math.sin(a+i*.8)+lift*.9,k=1-z/860;
      const tone=school[i];
      const shape=this.form('carp-'+tone,m=>makeCarp(m,tone));
      gl.uniform1f(u.clock,t*(1.24-.4*sizes[i]));
      this.draw(shape,(p.x-w/2)*k,(p.y-h/2-lift)*k,z,size,roll+.2*Math.sin(t*1.7+i),.14*Math.sin(a),heading,i*2.5);
      if(t && outer && !rank){
        const trail=(t*.98+(right?.5:0))%1;
        const wake=path(a-.31-trail*.46);
        const r=(5+23*trail)*scale;
        water.beginPath();water.ellipse(wake.x,wake.y,r,r*.39,0,0,TAU);
        water.lineWidth=.76;water.strokeStyle='rgba(160,228,214,'+(.34*Math.sin(trail*Math.PI))+')';water.stroke();
      }
    }
  }

  render(g,w,h,cx,cy,scale,t,quiet){
    const {gl,program,u}=this;
    gl.useProgram(program);
    gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
    for(const i of this.attributes)gl.enableVertexAttribArray(i);
    gl.uniform4f(u.frame,w,h,cx,cy);
    gl.uniform1f(u.clock,t);
    gl.uniform1f(u.sceneScale,scale);
    const fish=tone=>this.form('carp-'+tone,m=>makeCarp(m,tone));
    // 玉珠与锦鲤共用三维深度，半径按投影反推，保证显示大小和命中范围一致。
    for (const p of g.projected) {
      if (p.dim) continue;
      const n = p.node;
      const hue = p.core ? (n.side==='yin-eye' ? '#ecfff7' : '#103230')
        : quiet ? (n.side==='yang' ? '#619585' : '#95ddc9') : GRAPH_CLUSTER_COLORS[n.colorKey].dark;
      const shape = this.form('taiji-'+hue, m => m.ball([0,0,0],[1,1,1],colour(hue,2),p.core?28:10));
      this.draw(shape,n.x,n.y,n.z,p.r/p.pScale);
    }
    for(const f of g.koiFish){
      if(f.zone==='outer')continue;
      const p=g.sampleKoiPos(f,t,w,h,scale,true), q=g.sampleKoiPos(f,t+.04,w,h,scale,true);
      const theta=Math.atan2(q[1]-p[1],q[0]-p[0]);
      this.draw(fish(f.tone),...p,f.size*(g.zenMode?1:.8),.16*Math.sin(t+f.wobble),0,theta,f.wobble);
    }
    // 外围锦鲤在水面游动，不随盘面翻转。
    const lakeScale=Math.min(w/930,h/790);
    gl.uniform1f(u.sceneScale,lakeScale);
    for(const f of g.koiFish){
      if(f.zone!=='outer')continue;
      const p=g.sampleKoiPos(f,t,w,h,scale),q=g.sampleKoiPos(f,t+.04,w,h,scale);
      const depth=28*Math.sin(.43*t+f.wobble), k=(1-depth/860)/lakeScale;
      this.draw(fish(f.tone),(p.sx-cx)*k,(p.sy-cy)*k,depth,f.size*p.pScale/lakeScale*(g.zenMode?1:.8),
        .24*Math.sin(t+f.wobble),.06*Math.cos(t),Math.atan2(q.sy-p.sy,q.sx-p.sx),f.wobble);
    }
    for(const i of this.attributes)gl.disableVertexAttribArray(i);
    gl.disable(gl.DEPTH_TEST);gl.useProgram(g.glDisc.program);
  }
}

module.exports = { InkStage };
