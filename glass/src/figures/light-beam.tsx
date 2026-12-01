import { useEffect, useRef } from 'react'

// Two light streaks meeting at a hot point, after the "Lights BG" Unicorn Studio scene.
// A warm cone opens to the left, a narrower cool cone to the right. They ignite as one thin
// line, split apart, then each breathes, tilts and drifts on its own slow cycle.

const VERT = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`

const FRAG = `precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uIntro;
uniform vec2 uFocus;
uniform float uSpread;

float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(hash(vec2(i,0.)),hash(vec2(i+1.,0.)),f);}
float wave(float t,float seed){return noise(t+seed)*2.-1.;}

// Brightness of a cone that opens along +x, per colour channel so its rim fringes.
vec3 cone(vec2 q,float open,vec3 disperse,float soft){
  float x=max(q.x,0.);
  vec3 w=(x*open+.006)*disperse;
  vec3 y=abs(vec3(q.y))/w;
  return exp(-pow(y,vec3(soft)));
}

void main(){
  float aspect=uRes.x/uRes.y;
  vec2 uv=gl_FragCoord.xy/uRes;
  float t=uTime;
  float ig=smoothstep(0.,1.,uIntro);
  float open=smoothstep(.25,1.,uIntro);

  // The pinch point drifts a little along the beam.
  vec2 f=uFocus+vec2(.018*sin(t*.31)+.01*wave(t*.4,3.),.006*wave(t*.27,9.));
  vec2 p=(uv-f)*vec2(aspect,1.);

  // Warm streak: opens to the left; its angle breathes and its axis tilts slowly.
  float lOpen=uSpread*(1.+.22*sin(t*.53)+.12*wave(t*.35,1.))*mix(.04,1.,open);
  float lTilt=.05*sin(t*.23)+.03*wave(t*.3,5.);
  vec2 ql=vec2(-p.x,p.y+p.x*lTilt);
  vec3 L=cone(ql,lOpen,vec3(1.1,1.,.86),1.5);
  float lLen=1.-exp(-max(-p.x,0.)*7.);
  float lPulse=.9+.1*sin(t*.9+1.)+.05*wave(t*1.3,2.);
  vec3 left=L*lLen*lPulse*vec3(1.,.95,.88);

  // Cool streak: narrower, opens to the right, on its own cycle.
  float rOpen=uSpread*.2*(1.+.3*sin(t*.71+2.)+.15*wave(t*.5,7.))*mix(.05,1.,open);
  float rTilt=-.04*sin(t*.29+1.)+.03*wave(t*.33,11.);
  vec2 qr=vec2(p.x,p.y-p.x*rTilt);
  vec3 R=cone(qr,rOpen,vec3(.92,1.,1.14),1.7);
  float rLen=(1.-exp(-max(p.x,0.)*24.))*exp(-max(p.x,0.)*.25);
  float rPulse=.88+.12*sin(t*1.1)+.06*wave(t*1.6,4.);
  vec3 right=R*rLen*rPulse*vec3(.86,.93,1.);

  // The hot point, with an amber fringe on the warm side and blue on the cool side.
  float d2=dot(p,p);
  vec3 core=vec3(1.,.72,.42)*(.0008/(d2+.00022))*smoothstep(.02,-.04,p.x)
           +vec3(.6,.75,1.)*(.0006/(d2+.00022))*smoothstep(-.02,.04,p.x);

  // Before it opens, the beam is one thin line across the width.
  float line=exp(-abs(p.y)*mix(260.,60.,ig))*(1.-open)*ig*1.4;
  vec3 lineCol=mix(vec3(1.,.7,.45),vec3(.65,.8,1.),smoothstep(-.3,.3,p.x));

  vec3 col=(left*.85+right*1.7)*ig+core*ig+lineCol*line;
  col+=vec3(1.,.95,.9)*exp(-pow(abs(p.y)/(max(-p.x,0.)*lOpen*2.4+.05),1.2))*smoothstep(0.,.9,-p.x)*.16*ig;

  col=1.-exp(-col*1.2);
  col+=(hash(gl_FragCoord.xy+fract(t)*91.)-.5)*.03;
  gl_FragColor=vec4(max(col,0.),1.);
}`

const INTRO_MS = 2600

type Props = { className?: string; focus?: [number, number]; spread?: number }

export function LightBeam({ className = '', focus = [0.66, 0.56], spread = 0.42 }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [fx, fy] = focus

  useEffect(() => {
    const canvas = ref.current
    const gl = canvas?.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' })
    if (!canvas || !gl) return

    const shader = (type: number, src: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      return s
    }
    const prog = gl.createProgram()!
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT))
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG))
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return
    gl.useProgram(prog)

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

    const uRes = gl.getUniformLocation(prog, 'uRes')
    const uTime = gl.getUniformLocation(prog, 'uTime')
    const uFocus = gl.getUniformLocation(prog, 'uFocus')
    const uSpread = gl.getUniformLocation(prog, 'uSpread')
    const uIntro = gl.getUniformLocation(prog, 'uIntro')

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // The beam is soft, so it renders below device resolution and is scaled up by CSS.
    const scale = Math.min(window.devicePixelRatio || 1, 1.5) * 0.6
    const aim = { x: 0, y: 0 }
    const eased = { x: 0, y: 0 }
    let raf = 0
    let visible = true
    let start = 0

    const draw = (now: number) => {
      if (!start) start = now
      eased.x += (aim.x - eased.x) * 0.04
      eased.y += (aim.y - eased.y) * 0.04
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(uRes, canvas.width, canvas.height)
      gl.uniform1f(uTime, reduce ? 4 : (now - start) / 1000)
      gl.uniform1f(uIntro, reduce ? 1 : Math.min(1, (now - start) / INTRO_MS))
      // On tall, narrow screens the beam moves above the headline and opens wider.
      const narrow = canvas.width / canvas.height < 0.8
      gl.uniform2f(uFocus, (narrow ? 0.78 : fx) + eased.x * 0.03, (narrow ? 0.86 : fy) - eased.y * 0.03)
      gl.uniform1f(uSpread, narrow ? spread * 1.6 : spread)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    const loop = (now: number) => {
      raf = 0
      if (!visible || document.hidden) return
      draw(now)
      if (!reduce) raf = requestAnimationFrame(loop)
    }
    const wake = () => {
      if (!raf && visible && !document.hidden) raf = requestAnimationFrame(loop)
    }

    const resize = () => {
      const r = canvas.getBoundingClientRect()
      canvas.width = Math.max(1, Math.round(r.width * scale))
      canvas.height = Math.max(1, Math.round(r.height * scale))
      draw(performance.now())
    }
    const onMove = (e: PointerEvent) => {
      aim.x = e.clientX / window.innerWidth - 0.5
      aim.y = e.clientY / window.innerHeight - 0.5
    }
    const onVisibility = () => wake()

    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    const io = new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting)
      wake()
    })
    io.observe(canvas)
    window.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('visibilitychange', onVisibility)
    resize()
    wake()

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('visibilitychange', onVisibility)
      gl.deleteBuffer(buf)
      gl.deleteProgram(prog)
    }
  }, [fx, fy, spread])

  return <canvas ref={ref} aria-hidden className={`pointer-events-none absolute inset-0 -z-10 block size-full ${className}`} />
}
