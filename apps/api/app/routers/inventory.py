"""Inventory movements — restock, dispense, expire, adjust medicine stock."""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from .. import models, schemas
from ..auth import get_current_user
from ..authz import require_permission
from ..database import get_db
from ..tenancy import assert_body_in_tenant, get_tenant_id, scoped
from ..utils import ListQuery, list_params, new_id, now_iso, paginate

router = APIRouter(prefix="/inventory", tags=["inventory"])


@router.get("/movements", response_model=list[schemas.InventoryMovementOut])
def list_movements(
    response: Response,
    medicine_id: Optional[str] = Query(default=None, alias="medicineId"),
    movement_type: Optional[str] = Query(default=None, alias="type"),
    params: ListQuery = Depends(list_params),
    db: Session = Depends(get_db),
    _: str = Depends(require_permission("inventory.read")),
    tenant_id: str = Depends(get_tenant_id),
):
    query = scoped(db, models.InventoryMovement, tenant_id)
    if medicine_id:
        query = query.filter(models.InventoryMovement.medicine_id == medicine_id)
    if movement_type:
        query = query.filter(models.InventoryMovement.movement_type == movement_type)
    query = query.order_by(models.InventoryMovement.created_at.desc())
    rows = paginate(query, response, params.limit, params.offset).all()
    return _enrich_many(db, tenant_id, rows)


@router.get("/low-stock", response_model=list[schemas.MedicineOut])
def list_low_stock(
    db: Session = Depends(get_db),
    _: str = Depends(require_permission("inventory.read")),
    tenant_id: str = Depends(get_tenant_id),
):
    """Medicines at or below their reorder level."""
    meds = (
        scoped(db, models.Medicine, tenant_id)
        .filter(models.Medicine.stock <= models.Medicine.reorder_level)
        .order_by(models.Medicine.stock.asc())
        .all()
    )
    return meds


@router.post("/restock", response_model=schemas.InventoryMovementOut, status_code=status.HTTP_201_CREATED)
def restock(
    body: schemas.RestockBody,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
    _: str = Depends(require_permission("inventory.manage")),
    tenant_id: str = Depends(get_tenant_id),
):
    # Every foreign key on the body, checked against the caller's tenant.
    # Without this a row filed here can point at another hospital's records,
    # and the display helpers then resolve that id to a real name.
    assert_body_in_tenant(db, body, tenant_id)
    med = scoped(db, models.Medicine, tenant_id).filter(models.Medicine.id == body.medicine_id).first()
    if med is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Medicine not found")
    med.stock += body.quantity
    movement = models.InventoryMovement(
        id=new_id("inv"),
        hospital_id=tenant_id,
        medicine_id=body.medicine_id,
        movement_type="restock",
        quantity=body.quantity,
        lot_number=body.lot_number,
        expiry_date=body.expiry_date,
        notes=body.notes,
        performed_by=user.id,
        created_at=now_iso(),
    )
    db.add(movement)
    db.commit()
    db.refresh(movement)
    return _enrich(db, tenant_id, movement)


@router.post("/adjust", response_model=schemas.InventoryMovementOut, status_code=status.HTTP_201_CREATED)
def adjust(
    body: schemas.InventoryAdjustBody,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
    _: str = Depends(require_permission("inventory.manage")),
    tenant_id: str = Depends(get_tenant_id),
):
    # Every foreign key on the body, checked against the caller's tenant.
    # Without this a row filed here can point at another hospital's records,
    # and the display helpers then resolve that id to a real name.
    assert_body_in_tenant(db, body, tenant_id)
    med = scoped(db, models.Medicine, tenant_id).filter(models.Medicine.id == body.medicine_id).first()
    if med is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Medicine not found")
    med.stock = max(0, med.stock + body.quantity)
    movement = models.InventoryMovement(
        id=new_id("inv"),
        hospital_id=tenant_id,
        medicine_id=body.medicine_id,
        movement_type=body.movement_type,
        quantity=body.quantity,
        notes=body.notes,
        performed_by=user.id,
        created_at=now_iso(),
    )
    db.add(movement)
    db.commit()
    db.refresh(movement)
    return _enrich(db, tenant_id, movement)


def _enrich(db: Session, tenant_id: str, m: models.InventoryMovement) -> schemas.InventoryMovementOut:
    return _enrich_many(db, tenant_id, [m])[0]


def _enrich_many(
    db: Session, tenant_id: str, movements: list[models.InventoryMovement]
) -> list[schemas.InventoryMovementOut]:
    """Medicine and performer names for a page of ledger rows — two queries for
    the whole page, not two per row."""
    if not movements:
        return []
    medicine_names = dict(
        scoped(db, models.Medicine, tenant_id)
        .with_entities(models.Medicine.id, models.Medicine.name)
        .filter(models.Medicine.id.in_({m.medicine_id for m in movements}))
        .all()
    )
    performer_names = dict(
        db.query(models.User.id, models.User.name)
        .filter(models.User.id.in_({m.performed_by for m in movements}))
        .all()
    )
    results = []
    for m in movements:
        result = schemas.InventoryMovementOut.model_validate(m)
        if m.medicine_id in medicine_names:
            result.medicine_name = medicine_names[m.medicine_id]
        if m.performed_by in performer_names:
            result.performed_by_name = performer_names[m.performed_by]
        results.append(result)
    return results
