import { defineConfig } from 'vite';
export default defineConfig({
  base:'./',
  plugins:[{
    name:'guide-offline-assets',
    generateBundle(_options,bundle){
      this.emitFile({type:'asset',fileName:'offline-assets.json',source:JSON.stringify(Object.keys(bundle).filter(name=>/\.(js|css)$/.test(name)))});
    }
  }]
});
