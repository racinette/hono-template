import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { routeTable } from '../../scripts/route-table.ts';

describe('the route table', () => {
  test('has each folder as its path, a folder in brackets a parameter after its neighbours', () => {
    assert.equal(
      routeTable([
        'api/orders/[order]/items',
        'api/orders/[order]',
        'api/orders/to-send',
        'api/orders',
      ]),
      `import { route as orders } from '#src/routes/api/orders/route.ts';
import { route as ordersToSend } from '#src/routes/api/orders/to-send/route.ts';
import { route as ordersOrder } from '#src/routes/api/orders/[order]/route.ts';
import { route as ordersOrderItems } from '#src/routes/api/orders/[order]/items/route.ts';

export const routes = {
'/api/orders': orders,
'/api/orders/to-send': ordersToSend,
'/api/orders/{order}': ordersOrder,
'/api/orders/{order}/items': ordersOrderItems,
};
`,
    );
  });
});
