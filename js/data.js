// Water Filter BD — static data. UMD: Node tests + browser.
// Template names are i18n keys; life values live in js/filter.js.
(function (root) {
  'use strict';

  var TEMPLATE_I18N = {
    sediment: 'tplSediment',
    carbon: 'tplCarbon',
    ro_membrane: 'tplRoMembrane',
    uv_lamp: 'tplUvLamp',
    post_carbon: 'tplPostCarbon',
    mineral: 'tplMineral'
  };

  var TYPE_I18N = {
    ro: 'typeRO',
    uv: 'typeUV',
    uf: 'typeUF',
    carbon: 'typeCarbon',
    gravity: 'typeGravity',
    tap: 'typeTap'
  };

  var api = { TEMPLATE_I18N: TEMPLATE_I18N, TYPE_I18N: TYPE_I18N };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WaterFilterData = api;
})(typeof window !== 'undefined' ? window : globalThis);
