<?php

class ImportController
{
    public function types(Request $req): void
    {
        $out = [];
        foreach (ImportService::types() as $type) {
            $schema = ImportService::schema($type['key']);
            $out[] = array_merge($type, ['fields' => $schema['fields']]);
        }
        Response::success(['types' => $out]);
    }

    public function sample(Request $req, array $params): void
    {
        ImportService::sample((string) ($params['type'] ?? ''));
    }

    public function commit(Request $req): void
    {
        $type = (string) $req->input('type', '');
        $rows = $req->body['rows'] ?? [];
        if (!is_array($rows)) {
            throw new AppException('Rows must be an array', 422);
        }
        $partyId = (int) ($req->input('party_id', $req->body['party_id'] ?? 0) ?: 0);
        Response::success(
            ImportService::commit($type, $rows, $partyId > 0 ? $partyId : null),
            'Import finished'
        );
    }
}
