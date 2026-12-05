import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { routeTable } from '../../scripts/route-table.js';

describe('the route table', () => {
  test('has each folder as its path and its method, a folder in brackets a parameter after its neighbours', () => {
    assert.equal(
      routeTable([
        'api/orders/[order]/items/GET',
        'api/orders/[order]/GET',
        'api/orders/to-send/GET',
        'api/orders/POST',
        'api/orders/GET',
      ]),
      `import type { Routes } from '#src/lib/http/types.js';
import { route as ordersGET } from '#src/routes/api/orders/GET/route.js';
import { route as ordersPOST } from '#src/routes/api/orders/POST/route.js';
import { route as ordersToSendGET } from '#src/routes/api/orders/to-send/GET/route.js';
import { route as ordersOrderGET } from '#src/routes/api/orders/[order]/GET/route.js';
import { route as ordersOrderItemsGET } from '#src/routes/api/orders/[order]/items/GET/route.js';

export const routes = {
'/api/orders': {
GET: ordersGET,
POST: ordersPOST,
},
'/api/orders/to-send': {
GET: ordersToSendGET,
},
'/api/orders/{order}': {
GET: ordersOrderGET,
},
'/api/orders/{order}/items': {
GET: ordersOrderItemsGET,
},
} satisfies Routes;
`,
    );
  });
});
