// Only re-measure the clip when the projected card moves or changes size.
export function projectGlass(card:HTMLElement,box:DOMRect,stage:DOMRect){
  const x=box.left-stage.left,y=box.top-stage.top,w=box.width,h=box.height;
  if(x>=stage.width||y>=stage.height||x+w<=0||y+h<=0)return;
  const cssWidth=card.offsetWidth,cssHeight=card.offsetHeight;
  if(!cssWidth||!cssHeight)return;
  const bubble=card.classList.contains('marketing-bubble');
  const clip=new Path2D();
  if(bubble)clip.ellipse(x+w/2,y+h/2,w/2,h/2,0,0,Math.PI*2);
  else {
    const css=getComputedStyle(card);
    function corner(value:string){
      const [a,b=a]=value.split(' ');
      return {x:parseFloat(a)*(a.endsWith('%')?w/100:w/cssWidth),
        y:parseFloat(b)*(b.endsWith('%')?h/100:h/cssHeight)};
    }
    clip.roundRect(x,y,w,h,[css.borderTopLeftRadius,css.borderTopRightRadius,css.borderBottomRightRadius,css.borderBottomLeftRadius].map(corner));
  }
  return {x,y,w,h,cssWidth,cssHeight,bubble,clip};
}

// One reusable lens for the sky panels and underwater bubbles. The source is
// the composited scene, so headings and other foreground UI stay in focus.
export function createMarketingGlass(){
  const output=document.createElement('canvas');
  const gl=output.getContext('webgl',{antialias:false,depth:false});
  if(!gl)return;
  const program=gl.createProgram()!;
  function compile(kind:number,source:string){
    const shader=gl!.createShader(kind)!;
    gl!.shaderSource(shader,source);
    gl!.compileShader(shader);
    gl!.attachShader(program,shader);
    gl!.deleteShader(shader);
  }
  compile(gl.VERTEX_SHADER,`
    attribute vec2 p;
    varying vec2 uv;
    void main(){uv=vec2(.5+.5*p.x,.5-.5*p.y);gl_Position=vec4(p,0.,1.);}
  `);
  compile(gl.FRAGMENT_SHADER,`
    precision highp float;
    varying vec2 uv;
    uniform sampler2D scene;
    uniform float strength, roundness;
    void main(){
      vec2 p=uv*2.-1.;
      float radial=mix(max(abs(p.x),abs(p.y)),length(p),roundness);
      if(radial>1.015){gl_FragColor=vec4(0.);return;}
      float rim=smoothstep(.35,1.,radial);
      float power=strength*rim*rim;
      if(power<.001){gl_FragColor=texture2D(scene,uv);return;}
      vec2 shift=p*power;
      // Keep the vertical path continuous through the curved bubble rim.
      vec2 q=uv-vec2(.062,mix(.062,.014,roundness))*shift;
      // Stagger the split in soft horizontal bands without temporal flicker.
      float band=smoothstep(.64,.98,sin(p.y*81.+sin(p.y*37.)*2.));
      vec2 fringe=.018*shift+vec2(.006*band*power,0.);
      vec4 c=texture2D(scene,q);
      // Tint only the displaced edge detail, preserving the underlying scene.
      vec3 luma=vec3(.299,.587,.114);
      vec4 a=texture2D(scene,q-fringe), b=texture2D(scene,q+fringe);
      float outer=dot(a.rgb-c.rgb,luma);
      float inner=dot(b.rgb-c.rgb,luma);
      vec3 blue=vec3(.08,.27,1.);
      vec3 pink=vec3(1.,.04,.68);
      vec3 split=blue*max(outer,0.)+pink*max(inner,0.);
      float edge=max(abs(inner),abs(outer));
      vec3 violet=mix(vec3(.35,.07,1.),vec3(1.,.04,.76),smoothstep(-.4,.4,inner-outer));
      c.rgb=mix(c.rgb,violet*dot(c.rgb,luma),smoothstep(.02,.55,edge)*.67);
      c.rgb+=split*(1.16+.2*band);
      vec4 soft=(a+b)*.5;
      gl_FragColor=mix(c,soft,.26*power);
    }
  `);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);return;}
  gl.useProgram(program);
  const buffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const p=gl.getAttribLocation(program,'p');
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p,2,gl.FLOAT,false,0,0);
  const texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,1);
  const strength=gl.getUniformLocation(program,'strength');
  const roundness=gl.getUniformLocation(program,'roundness');
  const crop=document.createElement('canvas');
  const source=crop.getContext('2d')!;
  return {
    paint(ctx:CanvasRenderingContext2D,lens:NonNullable<ReturnType<typeof projectGlass>>,amount:number,
      scale:number,limit:number,moving:boolean){
      if(gl.isContextLost())return;
      const {x,y,w,h,cssWidth,cssHeight,bubble,clip}=lens;
      // Project the same buffers as the card grows, without resizing each frame.
      const detail=Math.min(scale,limit/Math.max(cssWidth,cssHeight));
      const width=Math.ceil(cssWidth*detail);
      const height=Math.ceil(cssHeight*detail);
      if(width<1||height<1)return;
      if(output.width!==width||output.height!==height){
        output.width=crop.width=width;output.height=crop.height=height;
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      }
      source.clearRect(0,0,width,height);
      source.drawImage(ctx.canvas,x*scale,y*scale,w*scale,h*scale,0,0,width,height);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,crop);
      gl.uniform1f(strength,amount);
      gl.uniform1f(roundness,bubble?1:0);
      // Shade a smaller region in motion without reallocating the canvas or texture.
      const rw=moving?Math.ceil(width*.82):width,rh=moving?Math.ceil(height*.82):height;
      gl.viewport(0,height-rh,rw,rh);
      gl.drawArrays(gl.TRIANGLES,0,3);
      ctx.save();
      ctx.clip(clip);
      ctx.drawImage(output,0,0,rw,rh,x,y,w,h);
      ctx.restore();
    },
    dispose(){gl.deleteTexture(texture);gl.deleteBuffer(buffer);gl.deleteProgram(program);}
  };
}
