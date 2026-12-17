export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Student Attendance Management System API',
    version: '1.0.0',
    description:
      'REST API for the Student Attendance Management System serving both the Flutter Mobile Scanner App and the React Admin Dashboard. All attendance timestamps are generated strictly by the backend in Asia/Kolkata (IST).',
  },
  servers: [
    {
      url: '/api/v1',
      description: 'API v1 Base Path',
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          error: {
            type: 'object',
            properties: {
              code: { type: 'string', example: 'ALREADY_CHECKED_OUT' },
              message: { type: 'string' },
              details: {},
            },
          },
        },
      },
      LoginRequest: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: 'string', format: 'password' },
        },
      },
      ScanRequest: {
        type: 'object',
        required: ['rawBarcode'],
        properties: {
          rawBarcode: {
            type: 'string',
            description: 'Exact raw barcode value returned by mobile_scanner without assuming format',
          },
          barcodeFormat: { type: 'string', example: 'code128' },
          deviceInfo: { type: 'string', example: 'Flutter Mobile Scanner / Android' },
        },
      },
      CreateStudentRequest: {
        type: 'object',
        required: ['studentId', 'barcodeValue', 'name', 'department', 'year'],
        properties: {
          studentId: { type: 'string', example: 'CS2024001' },
          barcodeValue: { type: 'string', example: 'ID-CS2024001' },
          barcodeFormat: { type: 'string', example: 'code128' },
          name: { type: 'string', example: 'Aarav Sharma' },
          department: { type: 'string', example: 'Computer Science' },
          year: { type: 'integer', minimum: 1, maximum: 6, example: 2 },
          section: { type: 'string', example: 'A' },
          email: { type: 'string', format: 'email' },
          phone: { type: 'string' },
          status: { type: 'string', enum: ['active', 'inactive', 'graduated'] },
        },
      },
      InspectBarcodeRequest: {
        type: 'object',
        required: ['rawValue'],
        properties: {
          rawValue: { type: 'string' },
          format: { type: 'string' },
          deviceInfo: { type: 'string' },
          notes: { type: 'string' },
          saveSample: { type: 'boolean', default: true },
        },
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        summary: 'API health check with backend Asia/Kolkata server time',
        security: [],
        responses: {
          '200': { description: 'Healthy response with server IST timestamp' },
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Authenticate admin or staff user and issue access + refresh tokens',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' } },
          },
        },
        responses: {
          '200': { description: 'JWT access and refresh tokens with user profile' },
          '401': { description: 'Invalid credentials' },
        },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate refresh token and issue new access + refresh tokens',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['refreshToken'],
                properties: { refreshToken: { type: 'string' } },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Rotated token pair' },
          '401': { description: 'Invalid, expired, or reused refresh token' },
        },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Revoke active refresh token family',
        responses: { '200': { description: 'Logged out' } },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get authenticated user profile',
        responses: { '200': { description: 'Current user profile' } },
      },
    },
    '/attendance/scan': {
      post: {
        tags: ['Attendance'],
        summary: 'Concurrency-safe atomic barcode scan (1st scan -> IN, 2nd scan -> OUT, 3rd+ -> 409 REJECTED)',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/ScanRequest' } },
          },
        },
        responses: {
          '201': { description: 'First scan of the day: CHECK_IN recorded in Asia/Kolkata' },
          '200': { description: 'Second scan of the day: CHECK_OUT recorded in Asia/Kolkata' },
          '404': { description: 'Barcode not registered to any student' },
          '409': { description: 'Already checked OUT for today; subsequent scan rejected' },
        },
      },
    },
    '/attendance/today': {
      get: {
        tags: ['Attendance'],
        summary: "Get today's attendance records and summary (Asia/Kolkata date)",
        responses: { '200': { description: "Today's summary and paginated records" } },
      },
    },
    '/attendance': {
      get: {
        tags: ['Attendance'],
        summary: 'List attendance records with date, status, department, and search filters',
        responses: { '200': { description: 'Paginated attendance list' } },
      },
    },
    '/attendance/export': {
      get: {
        tags: ['Attendance'],
        summary: 'Export filtered attendance records as CSV (Admin only)',
        responses: { '200': { description: 'CSV file download' } },
      },
    },
    '/attendance/{id}/override': {
      patch: {
        tags: ['Attendance'],
        summary: 'Admin-only manual attendance correction inside a transaction',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Updated attendance record with audit trail entry' } },
      },
    },
    '/students': {
      get: {
        tags: ['Students'],
        summary: 'List and search students',
        responses: { '200': { description: 'Paginated students' } },
      },
      post: {
        tags: ['Students'],
        summary: 'Create a student with their existing ID card barcode (Admin only)',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/CreateStudentRequest' } },
          },
        },
        responses: {
          '201': { description: 'Student created' },
          '409': { description: 'Duplicate studentId or barcodeValue' },
        },
      },
    },
    '/students/bulk': {
      post: {
        tags: ['Students'],
        summary: 'Bulk import students inside a MongoDB transaction (Admin only)',
        responses: { '201': { description: 'Bulk import succeeded' } },
      },
    },
    '/barcodes/inspect': {
      post: {
        tags: ['Barcode Inspector'],
        summary: 'Inspect raw scanned ID card payload without format assumptions and save sample',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/InspectBarcodeRequest' } },
          },
        },
        responses: { '200': { description: 'Detailed raw character/hex inspection report' } },
      },
    },
    '/barcodes/samples': {
      get: {
        tags: ['Barcode Inspector'],
        summary: 'List captured raw barcode samples from real student ID cards',
        responses: { '200': { description: 'List of captured samples' } },
      },
    },
    '/barcodes/config': {
      get: {
        tags: ['Barcode Inspector'],
        summary: 'Get active barcode parser rule configuration',
        responses: { '200': { description: 'Active barcode config' } },
      },
      put: {
        tags: ['Barcode Inspector'],
        summary: 'Update active barcode parser configuration after inspecting real ID cards (Admin only)',
        responses: { '200': { description: 'Updated barcode config' } },
      },
    },
    '/barcodes/test-rule': {
      post: {
        tags: ['Barcode Inspector'],
        summary: 'Dry-run a candidate barcode parser rule against real captured samples (Admin only)',
        responses: { '200': { description: 'Rule evaluation results per sample' } },
      },
    },
    '/analytics/dashboard': {
      get: {
        tags: ['Analytics'],
        summary: 'Fetch KPI summary, N-day trend, department breakdown, IST hourly distribution, and recent scans',
        responses: { '200': { description: 'Analytics payload for Recharts dashboard' } },
      },
    },
    '/users': {
      get: {
        tags: ['Users'],
        summary: 'List admin and staff accounts (Admin only)',
        responses: { '200': { description: 'List of users' } },
      },
      post: {
        tags: ['Users'],
        summary: 'Create a new admin or staff account (Admin only)',
        responses: { '201': { description: 'User created' } },
      },
    },
  },
};
