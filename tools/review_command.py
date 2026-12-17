# GENERATED-BY: independent maintenance
# LAST-EDIT: 2026-12-17
# PURPOSE: Preview reviewed changes; keep verification and authority outside argv.
# ORIGIN: reviewed_changes and the portable CLI
# CUMULATIVE-DELTA: Separate authenticated host invocation from untrusted stdin previews.
import argparse
import base64
import json
from pathlib import Path
import sys

from tools import reviewed_changes as tx


def _packet(pin):
    raw = sys.stdin.buffer.read(4_194_305)
    if len(raw)>4_194_304 or tx.digest(raw)!=pin:
        raise ValueError('packet_mismatch')
    evidence = json.loads(raw)
    if evidence['operation']==tx.REGISTER:
        for rule in evidence['rules'].values():
            for key in ('before','replayed'):
                rule[key]=base64.b64decode(rule[key],validate=True)
    else:
        for key in ('complete_row','duplicate_tail'):
            evidence[key]=base64.b64decode(evidence[key],validate=True)
    return lambda *_: evidence


def main(argv=None, *, verify=None, authorize=None):
    parser=argparse.ArgumentParser(prog='research.py maintain-reviewed',allow_abbrev=False,
        description='默认只读。外部材料仅供对照，不能证明授权。受控调用方须独立核验来源和写入许可。')
    parser.add_argument('operation',choices=('register','repair','rollback'))
    parser.add_argument('--workspace',required=True)
    parser.add_argument('--stdin-sha256',help='只读对照：标准输入为 UTF-8 JSON，字节字段为 Base64。')
    parser.add_argument('--apply',action='store_true',help='申请执行，不代表批准。')
    parser.add_argument('--plan-sha256')
    parser.add_argument('--transaction')
    parser.add_argument('--receipt-sha256')
    args=parser.parse_args(argv)
    def deny(code):
        print(json.dumps(dict(ok=False,error=code,write_confirmed=False)))
        return 2
    denied=False
    def permission(*scope):
        nonlocal denied
        denied=authorize(*scope) is not True
        return not denied
    try:
        root=Path(args.workspace).resolve(strict=True)
        if args.apply and (not callable(authorize) or not callable(verify)):
            return deny('controlled_host_required')
        if args.stdin_sha256 is not None:
            if args.apply or verify is not None or args.operation=='rollback':
                return deny('preview_only_packet')
            verify=_packet(args.stdin_sha256)
        if not callable(verify):
            return deny('missing_verifier_or_preview_packet')
        if args.operation=='rollback':
            if not args.transaction or not tx._is_digest(args.receipt_sha256) or args.plan_sha256 is not None:
                return deny('receipt_required')
            # The trusted host must know this specific receipt independently of the workspace.
            if verify(root,'rollback',args.transaction,args.receipt_sha256) is not True:
                return deny('unverified_receipt')
            result=tx.rollback(root,args.transaction,receipt_sha256=args.receipt_sha256,
                               authorize=permission,preview_only=not args.apply)
        else:
            if args.transaction is not None or args.receipt_sha256 is not None:
                return deny('unexpected_receipt')
            op=tx.REGISTER if args.operation=='register' else tx.REPAIR
            if args.apply:
                if not tx._is_digest(args.plan_sha256):
                    return deny('plan_required')
                result=tx.apply(root,op,verify,expected=args.plan_sha256,authorize=permission)
            else:
                if args.plan_sha256 is not None:
                    return deny('unexpected_plan')
                result=tx.preview(root,op,verify)
                result['verification']='untrusted_input' if args.stdin_sha256 else 'host_verifier'
        print(json.dumps(dict(ok=True,**result),ensure_ascii=True))
        return 0
    except Exception:
        if denied:
            return deny('authorization_denied')
        # Never include parser diagnostics, evidence bytes or callback exception text.
        return deny('check_backup_and_state' if args.apply else 'preview_rejected')
