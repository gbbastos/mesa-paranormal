import { createApp } from 'vue'
import App from './App.vue'
import router from './router.js'
import './styles.css'
import { imgSrc } from './lib/imgSrc.js'

const app = createApp(App)
app.config.globalProperties.$img = imgSrc
app.use(router).mount('#app')
