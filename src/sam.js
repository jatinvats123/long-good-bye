export class Sam{
 constructor(){this.images=[1,2,3,4].map(i=>{const image=new Image();image.src='/sam/panorama'+i+'.jpg';return image;});}
 draw(canvas,frame=0,at=0){const offset=at?Math.min(23,Math.floor(Math.max(0,Date.now()-at)*24/1000)):0;let n=Math.max(0,Math.min(93,frame+offset)),strip=0;for(const count of[24,23,24,23]){if(n<count)break;n-=count;strip++;}const image=this.images[strip],ctx=canvas.getContext('2d');if(!image?.complete||!image.naturalWidth)return;const scale=Math.max(canvas.width/640,canvas.height/480),w=640*scale,h=480*scale;ctx.drawImage(image,n*640,0,640,480,(canvas.width-w)/2,(canvas.height-h)/2,w,h);}
}
