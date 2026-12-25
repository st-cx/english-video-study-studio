import {createRoot} from 'react-dom/client';
import type {EpisodePackage} from './shared';
import {StudySession} from './StudySession';
import {LayoutGallery} from './LayoutGallery';
declare global {interface Window {EPISODE_DATA:EpisodePackage}}
const lesson=window.EPISODE_DATA;
const reviewLayout=new URLSearchParams(location.search).get('review')==='layout'&&lesson.words.length>0;
createRoot(document.getElementById('study-root')!).render(reviewLayout?<LayoutGallery episode={lesson}/>:<StudySession episode={lesson}/>);
