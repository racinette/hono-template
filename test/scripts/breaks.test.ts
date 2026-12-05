import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { breaksOf } from '../../scripts/breaks.js';

const order = {
  type: 'object',
  properties: {
    number: { type: 'integer' },
    state: { type: 'string', enum: ['open', 'sent'] },
    lines: {
      type: 'array',
      items: { type: 'object', properties: { item: { type: 'string' } } },
    },
  },
  required: ['number', 'state'],
};
const json = (schema: object) => ({
  content: { 'application/json': { schema } },
});
const api = ({
  answer = order,
  body = order,
  parameters = [
    { in: 'path', name: 'order', required: true, schema: { type: 'integer' } },
  ],
  responses,
}: {
  answer?: object;
  body?: object;
  parameters?: object[];
  responses?: object;
} = {}) => ({
  paths: {
    '/api/orders/{order}': {
      get: {
        parameters,
        responses: responses ?? {
          200: json(answer),
          404: json({ type: 'object' }),
        },
      },
      put: {
        parameters,
        requestBody: { required: true, ...json(body) },
        responses: { 204: {} },
      },
    },
  },
});
const { properties } = order;

describe('what a description breaks', () => {
  test('is nothing where it is as it was, or only adds', () => {
    assert.deepEqual(breaksOf(api(), api()), []);
    const more = {
      ...order,
      properties: { ...properties, note: { type: 'string' } },
    };
    const added = api({ answer: more, body: more });
    assert.deepEqual(breaksOf(api(), added), []);
    assert.deepEqual(
      breaksOf(api(), {
        paths: { ...added.paths, '/api/orders': { get: { responses: {} } } },
      }),
      [],
    );
    const optional = [
      ...api().paths['/api/orders/{order}'].get.parameters,
      { in: 'query', name: 'full' },
    ];
    assert.deepEqual(breaksOf(api(), api({ parameters: optional })), []);
  });

  test('is an endpoint, a status, a parameter or a field that is not there any more', () => {
    const { get } = api().paths['/api/orders/{order}'];
    assert.deepEqual(
      breaksOf(api(), { paths: { '/api/orders/{order}': { get } } }),
      ['PUT /api/orders/{order}: is not there any more'],
    );
    assert.deepEqual(breaksOf(api(), { paths: {} }), [
      'GET /api/orders/{order}: is not there any more',
      'PUT /api/orders/{order}: is not there any more',
    ]);
    assert.deepEqual(
      breaksOf(api(), api({ responses: { 200: json(order) } })),
      ['GET /api/orders/{order}, 404: is not answered any more'],
    );
    assert.deepEqual(breaksOf(api(), api({ parameters: [] })), [
      'GET /api/orders/{order}, path order: is not taken any more',
      'PUT /api/orders/{order}, path order: is not taken any more',
    ]);
    const rest = { number: properties.number, lines: properties.lines };
    assert.deepEqual(
      breaksOf(
        api(),
        api({ answer: { ...order, properties: rest, required: ['number'] } }),
      ),
      ['GET /api/orders/{order}, 200.state: is not there any more'],
    );
    const lines = { type: 'array', items: { type: 'object', properties: {} } };
    assert.deepEqual(
      breaksOf(
        api(),
        api({ body: { ...order, properties: { ...properties, lines } } }),
      ),
      ['PUT /api/orders/{order}, body.lines[].item: is not there any more'],
    );
  });

  test('is what an answer no longer promises, and what is of another type', () => {
    assert.deepEqual(
      breaksOf(api(), api({ answer: { ...order, required: ['number'] } })),
      ['GET /api/orders/{order}, 200.state: may now be left out of the answer'],
    );
    const text = {
      ...order,
      properties: { ...properties, number: { type: 'string' } },
    };
    assert.deepEqual(breaksOf(api(), api({ answer: text })), [
      'GET /api/orders/{order}, 200.number: was "integer", and is "string"',
    ]);
    // What an answer may newly be, of a list of values, is not held against it; what a request may be, is.
    const fewer = {
      ...order,
      properties: { ...properties, state: { type: 'string', enum: ['open'] } },
    };
    assert.deepEqual(breaksOf(api(), api({ answer: fewer })), []);
    assert.deepEqual(breaksOf(api(), api({ body: fewer })), [
      'PUT /api/orders/{order}, body.state: "sent" is not taken any more',
    ]);
  });

  test('is what a request must now have', () => {
    assert.deepEqual(
      breaksOf(
        api(),
        api({ body: { ...order, required: ['number', 'state', 'lines'] } }),
      ),
      ['PUT /api/orders/{order}, body.lines: must now be given'],
    );
    // An answer that promises more breaks nothing.
    assert.deepEqual(
      breaksOf(
        api(),
        api({ answer: { ...order, required: ['number', 'state', 'lines'] } }),
      ),
      [],
    );
    const more = [
      ...api().paths['/api/orders/{order}'].get.parameters,
      { in: 'query', name: 'full', required: true },
    ];
    assert.deepEqual(breaksOf(api(), api({ parameters: more })), [
      'GET /api/orders/{order}, query full: must now be given',
      'PUT /api/orders/{order}, query full: must now be given',
    ]);
  });
});
