// The chunky pixel art look: draw small, put a dark line round things, blow it up with hard edges.
import * as THREE from 'three';

export class PixelScreen {
  constructor(renderer) {
    this.renderer = renderer;
    this.rows = 540;
    this.target = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      depthTexture: new THREE.DepthTexture(4, 4),
    });
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.target.texture }, tDepth: { value: this.target.depthTexture },
        texel: { value: new THREE.Vector2() }, near: { value: 1 }, far: { value: 1000 }, ortho: { value: 1 },
        flash: { value: 0 },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `
        uniform sampler2D tColor, tDepth; uniform vec2 texel; uniform float near, far, ortho, flash; varying vec2 vUv;
        float dist(vec2 uv){
          float d = texture2D(tDepth, uv).x;
          return ortho > .5 ? near + d * (far - near) : near * far / (far - d * (far - near));
        }
        float bayer(vec2 p){
          vec2 a = mod(floor(p), 4.);
          float m[16] = float[16](0.,8.,2.,10., 12.,4.,14.,6., 3.,11.,1.,9., 15.,7.,13.,5.);
          return m[int(a.x) + int(a.y) * 4] / 16. - .47;
        }
        void main(){
          vec3 c = texture2D(tColor, vUv).rgb;
          float z = dist(vUv);
          float far4 = max(max(dist(vUv + vec2(texel.x, 0.)), dist(vUv - vec2(texel.x, 0.))),
                           max(dist(vUv + vec2(0., texel.y)), dist(vUv - vec2(0., texel.y))));
          float limit = ortho > .5 ? 1.4 : .12 * z + .6;
          if (far4 - z > limit) c *= .34;
          c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
          c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.16);
          c = floor(c * 36. + .5 + bayer(vUv / texel) * .35) / 36.; // only a trace of dither, so flat things stay flat
          gl_FragColor = vec4(mix(c, vec3(1., .97, .85), flash), 1.);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material));
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  resize(width, height) {
    const ratio = window.devicePixelRatio || 1;
    // One art pixel is a few screen pixels; about this many art rows whatever the monitor.
    this.pixel = Math.max(2, Math.round(height * ratio / this.rows));
    const w = Math.max(2, Math.ceil(width * ratio / this.pixel)), h = Math.max(2, Math.ceil(height * ratio / this.pixel));
    this.target.setSize(w, h);
    // The canvas is only as big as the art; the page scales it up with hard edges. Far less to colour in.
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.material.uniforms.texel.value.set(1 / w, 1 / h);
  }

  render(scene, camera) {
    const u = this.material.uniforms;
    u.near.value = camera.near; u.far.value = camera.far; u.ortho.value = camera.isOrthographicCamera ? 1 : 0;
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.camera);
  }
}
