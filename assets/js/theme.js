// Set the theme before first paint: saved choice, else the system setting.
// Loaded as a normal (blocking) script in <head> so the page never flashes the wrong theme.
(function(){ var d=document.documentElement, t=null; d.className+=' no-js'; try{ t=localStorage.getItem('theme'); }catch(e){}
  if(t!=='light'&&t!=='dark') t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
  d.setAttribute('data-theme',t); })();
