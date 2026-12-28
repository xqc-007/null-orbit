const $ = id => document.getElementById(id);
const canvas = $('space'), tilt = $('tilt'), zoom = $('zoom');
const tau = Math.PI * 2;
const samples = 513, rows = 2048, width = samples + 1, limit = 64;

function program(gl, fragment) {
  const handle = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, `#version 300 es
    void main() {
      vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
      gl_Position = vec4(p,0.,1.);
    }`], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(handle, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(handle);
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(handle));
  const loc = name => gl.getUniformLocation(handle, name);
  return {handle, size:loc('size'), extent:loc('extent'), pitch:loc('pitch'),
          yaw:loc('yaw'), time:loc('clockTime'), limit:loc('limit')};
}

function drawPath(values, b, end) {
  const plot = $('chart'), ctx = plot.getContext('2d');
  const radius = Math.max(13, b*1.45);
  const unit = 158/radius;
  ctx.setTransform(unit,0,0,-unit,270,160);
  ctx.clearRect(-2*radius,-radius,4*radius,2*radius);
  ctx.lineWidth = 2/unit;
  ctx.strokeStyle = '#828991';
  ctx.setLineDash([6/unit,6/unit]);
  ctx.beginPath(); ctx.arc(0,0,3,0,tau); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#010204';
  ctx.beginPath(); ctx.arc(0,0,2,0,tau); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(100*radius, b);
  let last = 0;
  for(let i=1; i<values.length && values[i]>0; i++) {
    const a = 2*tau*i/(values.length-1);
    ctx.lineTo(Math.cos(a)/values[i], Math.sin(a)/values[i]);
    last = a;
  }
  const a = Math.abs(end) || last;
  const r = end>0 ? 100*radius : 2;
  if(end || !last) ctx.lineTo(r*Math.cos(a),r*Math.sin(a));
  ctx.strokeStyle = '#ffbb74'; ctx.lineWidth=3.5/unit; ctx.stroke();
  $('fate').textContent = end<0 || b===0 ? 'Captured' : end>0 ? 'Escaped' : 'Unresolved';
  $('impact').textContent = 'b = '+b.toFixed(3)+' M';
  $('angle').textContent = 'φ '+(a*360/tau).toFixed(1)+'°';
}

async function start() {
  const gl = canvas.getContext('webgl2', {alpha:false, antialias:false});
  if (!gl) throw Error('WebGL 2 is unavailable. Enable hardware acceleration or try another browser.');
  const bytes = Uint8Array.from(atob(encoded), c=>c.charCodeAt(0));
  const {instance} = await WebAssembly.instantiate(bytes);
  const wasm = instance.exports;
  wasm.__wasm_call_ctors?.();
  const length = width*rows, ptr = wasm.blood_alloc(length*4,16);
  if (!ptr || !wasm.atlas(limit,width,ptr,length)) throw Error('Orbit table allocation failed.');
  const paths = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,paths);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R32F,width,rows,0,gl.RED,gl.FLOAT,
                new Float32Array(wasm.memory.buffer,ptr,length));
  wasm.blood_free(ptr,length*4);
  const ray = wasm.blood_alloc(samples*4,16);
  if(!ray) throw Error('Ray buffer allocation failed.');
  const lens = program(gl,orbitShader), bloom = program(gl,bloomShader);
  const scene = gl.createTexture(), target = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D,scene);
  for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.bindFramebuffer(gl.FRAMEBUFFER,target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,scene,0);

  let yaw=0, time=0, last=0, frame=0, drag=null, inspect=false;
  let saveNext=false;
  let paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let point=[0.5,0.5];
  const extent=()=> (innerWidth<innerHeight ? 26 : 23)*100/zoom.value;
  function probe(){
    if(!inspect) return;
    const [x,y]=point;
    $('cross').style.left=x*100+'%';
    $('cross').style.top=y*100+'%';
    const b=Math.hypot((x-.5)*innerWidth,(y-.5)*innerHeight)*extent()/Math.min(innerWidth,innerHeight);
    const end=wasm.trace(b,ray,samples);
    drawPath(new Float32Array(wasm.memory.buffer,ray,samples),b,end);
  }
  function schedule(){ if(!frame) frame=requestAnimationFrame(render); }
  function pass(p,buffer,texture) {
    gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
    gl.useProgram(p.handle);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.uniform2f(p.size,canvas.width,canvas.height);
  }
  function render(now) {
    frame=0;
    if(!paused) time+=Math.min(100,now-last)/1000;
    last=now;
    pass(lens,target,paths);
    gl.uniform1f(lens.extent,extent());
    gl.uniform1f(lens.pitch,tilt.value*tau/360);
    gl.uniform1f(lens.yaw,yaw);
    gl.uniform1f(lens.time,time);
    gl.uniform1f(lens.limit,limit);
    gl.drawArrays(gl.TRIANGLES,0,3);
    pass(bloom,null,scene);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.drawArrays(gl.TRIANGLES,0,3);
    if(saveNext){
      saveNext=false;
      canvas.toBlob(blob=>{
        if(!blob) return;
        const link=document.createElement('a');
        link.download='null-orbit.png';
        link.href=URL.createObjectURL(blob);
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),30000);
      });
    }
    if(!paused) schedule();
  }
  function update(){
    $('degrees').textContent=tilt.value+'°';
    $('scale').textContent=(zoom.value/100).toFixed(2)+'×';
    $('icon').setAttribute('d',paused?'M7 5l11 7-11 7z':'M8 5v14m8-14v14');
    $('pause').setAttribute('aria-label',paused?'Play rotation':'Pause rotation');
    probe(); schedule();
  }
  function resize(){
    const ratio=Math.min(devicePixelRatio,Math.sqrt(2300000/(innerWidth*innerHeight)),4096/Math.max(innerWidth,innerHeight));
    canvas.width=Math.max(1,Math.round(innerWidth*ratio));
    canvas.height=Math.max(1,Math.round(innerHeight*ratio));
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.bindTexture(gl.TEXTURE_2D,scene);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,canvas.width,canvas.height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    update();
  }
  function select(e){point=[e.clientX/innerWidth,e.clientY/innerHeight];probe();}
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,tilt:+tilt.value,yaw};
    if(inspect) select(e);
  };
  canvas.onpointermove=e=>{
    if(!drag) return;
    if(inspect) return select(e);
    yaw=drag.yaw+(e.clientX-drag.x)*tau/innerWidth;
    tilt.value=drag.tilt+(drag.y-e.clientY)*100/innerHeight;
    update();
  };
  canvas.onlostpointercapture=()=>{drag=null;};
  canvas.onwheel=e=>{e.preventDefault();zoom.value=zoom.value*Math.exp(-e.deltaY*.001);update();};
  tilt.oninput=zoom.oninput=update;
  $('pause').onclick=()=>{paused=!paused;update();};
  $('inspect').onclick=()=>{
    inspect=!inspect;
    $('inspect').setAttribute('aria-pressed',String(inspect));
    $('probe').hidden=$('cross').hidden=!inspect;
    canvas.style.cursor=inspect?'crosshair':'';
    point=[.5+5.21*Math.min(innerWidth,innerHeight)/(extent()*innerWidth),.5];
    probe();
  };
  $('reset').onclick=()=>{
    if(inspect) $('inspect').click();
    tilt.value=8;zoom.value=100;yaw=time=0;update();
  };
  $('save').onclick=()=>{saveNext=true;schedule();};
  $('info').onclick=()=>$('about').showModal();
  $('full').hidden=!document.fullscreenEnabled;
  $('full').onclick=()=>document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  window.onkeydown=e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||$('about').open) return;
    if(e.code==='Space' && e.target.tagName!=='BUTTON'){e.preventDefault();$('pause').click();}
    if(e.code==='KeyR') $('reset').click();
    if(e.code==='KeyT') $('inspect').click();
  };
  window.onresize=resize;
  resize();
}
start().catch(err=>{ $('failure').hidden=false; $('failure').textContent=err.message; console.error(err); });
