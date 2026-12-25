import {defineConfig} from 'cf/config'

export default defineConfig({
  worker: {
    name: 'mille-jcd-atelier',
    compatibilityDate: '2026-12-25',
    domains: ['jcd.millejewellery.com'],
    workersDev: false,
    previewUrls: false,
    observability: {enabled:true, traces:{enabled:true}}
  }
})
