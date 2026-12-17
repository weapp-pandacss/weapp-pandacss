<script setup lang="ts">
import { onHide, onLaunch, onShow } from '@dcloudio/uni-app'

onLaunch(() => {
  console.log('App Launch')
})
onShow(() => {
  console.log('App Show')
})
onHide(() => {
  console.log('App Hide')
})
</script>

<style>
/* #ifdef H5 */

/* This example has no navigation shadow. Avoid Uni's unused CDN image preload. */
body::after {
  animation: none;
}

/* #endif */
</style>
