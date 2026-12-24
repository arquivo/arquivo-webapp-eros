//////////////////////////////////////////////////////////////////////////////////////////////////////////
// JavaScript functions for Arquivo.pt ///////////////////////////////////////////////////////////////////
//////////////////////////////////////////////////////////////////////////////////////////////////////////

'use strict';

// Every function declared at the top level of this file is a global, called from the
// templates (onclick attributes) and from the other scripts in public/js.
/* exported setInlineStyle, openAdvancedSearchForm, closeAdvancedSearch,
   showTable, showList, removeSearchBoxShadow,
   openImageDetailsModalWindow, closeImageDetailsModalWindow, dateFromTimestamp, isMobile,
   onSectionLoad, isValidUrl */
// `lang` is defined by views/templates/translatelibs.ejs. No page defines `urlParam`,
// so showTable and showList throw a ReferenceError if they are called.
/* global lang, urlParam */

// Replace (not merge) the inline style of the first element with this id.
// Does nothing when there is none.
function setInlineStyle(id, css) {
  const element = document.getElementById(id);
  if (element) {
    element.style.cssText = css;
  }
}

// starts: accordion function ////////////////////////////////////////////////////////////////////////////

// opens accordion
function openAdvancedSearchForm(){
 document.getElementById('accordion').style.display = "block";
 document.getElementById('closeAdvancedSearch').style.display = "block";
return false;
}
// closes accordion
function closeAdvancedSearch(){
 document.getElementById('accordion').style.display = "none";
return false;
}
// ends: accordion function /////////////////////////////////////////////////////////////////////////////

// shows replay table menu results and hide list menu results
function showTable() {
  var showTable = urlParam('table-results');
  if(showTable == "show-table") {
  setInlineStyle('replay-menu-table', "display: block");  
  setInlineStyle('replay-menu-list', "display: none");  
 }
}

// shows replay list menu results and hide table menu results
function showList() {
  var showTable = urlParam('table-results');
  if(showTable == "show-list") {
  setInlineStyle('replay-menu-list', "display: block");  
  setInlineStyle('replay-menu-table', "display: none");  
 }
}

// removes shadow from search input: homepage, page and image pages
function removeSearchBoxShadow() {
  setInlineStyle('submit-search-input', "-webkit-box-shadow: 0px 0px 0px 0px rgba(255 255 0 / 0%);box-shadow: 0px 0px 0px 0px rgba(255 255 0 / 0%);");
}

// shows image technical details window that stays on top of modal image, and moves the
// focus to it. What it covers is inert while it is open, so that Tab and screen readers
// stay out of it; the arrows beside the modal stay usable.
function openImageDetailsModalWindow() {
  setInlineStyle('modal-window-image-technical-details', "display: block;transition:0.5s");
  setInlineStyle('close-modal-tecnhical', "display:block; transition:0.5s");  
  document.querySelectorAll('.modal-image-details-container > button.close:not(#close-modal-tecnhical), '
    + '.modal-image-details-container > section:not(#modal-window-image-technical-details)')
    .forEach((element) => element.setAttribute('inert', ''));
  document.getElementById('modal-window-image-technical-details')?.focus();
}

// closes image technical details window that stays on top of modal image, and gives the
// focus back to its Details button
function closeImageDetailsModalWindow() {
  setInlineStyle('modal-window-image-technical-details', "display:none; transition:0.5s");   
  setInlineStyle('close-modal-tecnhical', "display:none; transition:0.5s");   
  document.querySelectorAll('.modal-image-details-container > [inert]')
    .forEach((element) => element.removeAttribute('inert'));
  document.getElementById('image-details-button')?.focus();
}


function dateFromTimestamp(timestamp,format='long'){
  // Month names by page language (the global `lang`): the ones the jQuery UI datepicker
  // used (pt from translations/libs.yml). __tests__/public-js/functions.test.js checks them.
  const MONTH_NAMES = {
    pt: {
      monthNames: ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"],
      monthNamesShort: ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"],
    },
    en: {
      monthNames: ["January","February","March","April","May","June","July","August","September","October","November","December"],
      monthNamesShort: ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],
    },
  };
  const availableFormats = ['long','medium','short'];

  if(!availableFormats.includes(format)){
    format = 'long';
  }
  
  const year = timestamp.slice(0,4)
  const month = timestamp.slice(4,6)
  const day = timestamp.slice(6,8)
  const hours = timestamp.slice(8,10)
  const minutes = timestamp.slice(10,12)

  if(format == 'long' && minutes.length < 2 ){
    format = 'medium'
  }

  let shortMonth = function(month){
    return MONTH_NAMES[lang].monthNamesShort[parseInt(month)-1];
  }
  let longMonth = function(month){
    return MONTH_NAMES[lang].monthNames[parseInt(month)-1];
  }
  switch (format){
    case 'long':
        return `${parseInt(day)} ${longMonth(month)} ${hours}h${minutes}, ${year}`;
    case 'medium':
      return `${parseInt(day)} ${longMonth(month)} ${year}`; 
    case 'short':
      return `${parseInt(day)} ${shortMonth(month)}`
    default:
      return 'ERROR';

  }
}

function isMobile () {
  return( /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ) || (window.matchMedia("(max-width: 767px)").matches);
}

function onSectionLoad(loadMessage,callback){
  const eventMethod = window.addEventListener ? "addEventListener" : "attachEvent";
  const messageEvent = eventMethod == "attachEvent" ? "onmessage" : "message";
  window[eventMethod](messageEvent, (e) => {
      const key = e.message ? "message" : "data";
      if(e[key] && e[key].arquivo_type && e[key].message){
          if(e[key].arquivo_type == 'section-loaded' && e[key].message == loadMessage){
              callback();
          }
      }
  }, true);
}

function isValidUrl(url) {
  if(typeof url !== 'string') { return false;}
  const urlPattern = /^\s*(((http|https):\/\/)?([a-zA-Z\d][-\w\.]*)\.([a-zA-Z\.]{2,6})([-\/\w\p{L}\.~,;:%&=?!+$#*@\(?\)?]*)\/?)\s*$/
  return urlPattern.test(url);
};