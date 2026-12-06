-- จำนวนแถวของตารางสำคัญ ใช้เทียบก่อนและหลังย้ายข้อมูล (scripts/export_data.sh และ import_data.sh)
SELECT 'knowledge', count(*) FROM knowledge
UNION ALL SELECT 'knowledge_published', count(*) FROM knowledge WHERE stage = 'published'
UNION ALL SELECT 'knowledge_versions', count(*) FROM _knowledge_v
UNION ALL SELECT 'media', count(*) FROM media
UNION ALL SELECT 'users', count(*) FROM users
UNION ALL SELECT 'units', count(*) FROM units
UNION ALL SELECT 'categories', count(*) FROM categories
UNION ALL SELECT 'templates', count(*) FROM templates
UNION ALL SELECT 'synonyms', count(*) FROM synonyms
UNION ALL SELECT 'source_refs', count(*) FROM source_refs
UNION ALL SELECT 'ratings', count(*) FROM ratings
UNION ALL SELECT 'view_events', count(*) FROM view_events
UNION ALL SELECT 'search_logs', count(*) FROM search_logs
UNION ALL SELECT 'api_tokens', count(*) FROM api_tokens
UNION ALL SELECT 'audit_logs', count(*) FROM audit_logs
UNION ALL SELECT 'payload_migrations', count(*) FROM payload_migrations;
