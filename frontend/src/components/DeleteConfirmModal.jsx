import { Alert, Modal, Space, Typography } from "antd";

export default function DeleteConfirmModal({ open, alarm, onCancel, onConfirm, loading }) {
  return (
    <Modal
      open={open}
      title="删除报警记录"
      onCancel={onCancel}
      onOk={onConfirm}
      okText="确认删除"
      cancelText="取消"
      okButtonProps={{ danger: true, loading }}
      centered
      destroyOnClose
    >
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        <Alert
          type="warning"
          showIcon
          message="此操作不可恢复"
          description="删除后该报警记录与相关通知将从系统中移除，请确认已经完成必要留存。"
        />
        <div className="delete-card">
          <Typography.Text type="secondary">将要删除的报警</Typography.Text>
          <Typography.Title level={5} style={{ marginTop: 8, marginBottom: 0 }}>
            {alarm?.title || "未选择报警"}
          </Typography.Title>
          <Typography.Paragraph style={{ marginTop: 8, marginBottom: 0 }}>
            编号：{alarm?.id ?? "-"}，位置：{alarm?.location || "-"}
          </Typography.Paragraph>
        </div>
      </Space>
    </Modal>
  );
}

