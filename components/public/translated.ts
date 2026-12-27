/**
 * For phones that translate the page. Chrome takes our words out and puts its
 * own in their place. When React then wants to take out what it put there, the
 * browser says that it isn't there, and the whole page falls over (React issue
 * 11538). So this comes before React: what has left already may stay gone, and
 * whatever stands in its place goes with it.
 */
export const bearTranslating = `(function () {
  var remove = Node.prototype.removeChild
  var insert = Node.prototype.insertBefore
  function inItsPlace(parent, gone) {
    var all = []
    for (var one = parent.firstChild; one; one = one.nextSibling) if (one.nodeName === "FONT") all.push(one)
    return gone.nodeType === 3 && all.length === 1 ? all[0] : null
  }
  Node.prototype.removeChild = function (child) {
    if (!child || child.parentNode === this) return remove.call(this, child)
    var instead = inItsPlace(this, child)
    if (instead) remove.call(this, instead)
    return child
  }
  Node.prototype.insertBefore = function (added, before) {
    return insert.call(this, added, before && before.parentNode !== this ? inItsPlace(this, before) : before)
  }
})()`
