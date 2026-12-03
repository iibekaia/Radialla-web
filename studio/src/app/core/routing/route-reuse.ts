import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, BaseRouteReuseStrategy } from '@angular/router';

/** Route data asking for a new page whenever the route's parameters change. */
export const FRESH_PER_PARAMS = 'freshPerParams';

/**
 * Angular keeps a page when only its parameters change. A live page owns one radio's broadcast,
 * microphone and music, so moving to another radio closes it and opens a new one instead.
 */
@Injectable()
export class StudioRouteReuse extends BaseRouteReuseStrategy {
  override shouldReuseRoute(future: ActivatedRouteSnapshot, current: ActivatedRouteSnapshot) {
    if (!super.shouldReuseRoute(future, current)) return false;
    if (!future.data[FRESH_PER_PARAMS]) return true;
    const keys = new Set([...Object.keys(future.params), ...Object.keys(current.params)]);
    return [...keys].every((key) => future.params[key] === current.params[key]);
  }
}
