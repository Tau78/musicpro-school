/* Polyfill ES5 per Safari 12 / iOS 12.5.8. Caricato prima dell'app. */
(function () {
  if (typeof globalThis === "undefined") {
    var root =
      typeof window !== "undefined"
        ? window
        : typeof self !== "undefined"
          ? self
          : typeof global !== "undefined"
            ? global
            : {};
    try {
      root.globalThis = root;
    } catch (e) {}
  }

  if (typeof Object.hasOwn !== "function") {
    Object.hasOwn = function (obj, prop) {
      return Object.prototype.hasOwnProperty.call(Object(obj), prop);
    };
  }

  function at(index) {
    var n = Math.trunc(Number(index)) || 0;
    var len = this.length;
    if (n < 0) n += len;
    if (n < 0 || n >= len) return undefined;
    return this[n];
  }

  if (!Array.prototype.at) Array.prototype.at = at;
  if (!String.prototype.at) String.prototype.at = at;

  if (!String.prototype.replaceAll) {
    String.prototype.replaceAll = function (search, replace) {
      if (search instanceof RegExp) {
        if (!search.global) {
          throw new TypeError("replaceAll must be called with a global RegExp");
        }
        return this.replace(search, replace);
      }
      return this.split(String(search)).join(replace);
    };
  }
})();
